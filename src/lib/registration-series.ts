// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Sign-up to a series of dates (#1921), the pure part: which days a series still has to produce,
 * and the outcome written for each. The production itself, under lock, is in
 * src/lib/registration-series-server.ts. Plan: docs/plan-activites-regulieres.md, section 2.
 */

export const SERIES_STATUSES = ["pending", "active", "stopped"] as const
export type SeriesStatus = (typeof SERIES_STATUSES)[number]

/** What the series did for a date when it was produced. Later changes are read on the registration. */
export type SeriesDateOutcome = "registered" | "waiting" | "requested" | "refused"

export type SeriesRefusalReason =
  | "full"
  | "overlap"
  | "role_limit"
  | "workload"
  | "minimum_age"
  | "reserved"
  | "assigned_only"

/** The outcome of a date whose registration exists, from the registration's status. */
export function outcomeOfStatus(status: string): Exclude<SeriesDateOutcome, "refused"> {
  if (status === "waiting" || status === "offered") return "waiting"
  if (status === "requested" || status === "unconfirmed") return "requested"
  return "registered"
}

/** A calendar day "YYYY-MM-DD" of a date stored at UTC midnight, like Shift.date. */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export type SeriesCandidateShift = { id: string; date: Date; startTime: string; status: string }

/**
 * The shifts a series still has to produce, in date order: the rule's open shifts at the series'
 * slot, inside its period (untilDay included, none = until the rule's end), not started yet, and
 * with no line in the series' log. A day already logged is never produced again, whatever
 * happened to its registration since (cancelled, swapped).
 */
export function seriesCandidates<S extends SeriesCandidateShift>(input: {
  shifts: S[]
  /** The slot's start; null for a rule with one shift a day, whose dates are its days (#1921). */
  startTime: string | null
  fromDay: Date
  untilDay: Date | null
  loggedDays: Iterable<string>
  /** When a shift starts, in the organisation's time zone. */
  startsAt: (shift: S) => Date
  now: Date
}): S[] {
  const logged = new Set(input.loggedDays)
  const from = dayKey(input.fromDay)
  const until = input.untilDay ? dayKey(input.untilDay) : null
  const seen = new Set<string>()
  return [...input.shifts]
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .filter((s) => {
      const day = dayKey(s.date)
      if (s.status !== "open" || (input.startTime !== null && s.startTime !== input.startTime)) return false
      if (day < from || (until && day > until)) return false
      if (logged.has(day) || seen.has(day)) return false
      if (input.startsAt(s).getTime() <= input.now.getTime()) return false
      seen.add(day)
      return true
    })
}
