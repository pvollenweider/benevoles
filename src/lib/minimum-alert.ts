// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Alert to the organisers when a shift is still below its minimum a few days before (#1924).
 * Pure, client-safe: the choices of the event form and which shifts to alert about now. The hourly
 * job (src/lib/minimum-alert-job.ts) reads the facts and queues the email.
 */
import { effectiveMinimum } from "./staffing"
import { localDateTimeToUtc } from "./time-zone"
import { todayInZone } from "./volunteer-absence"

export const MINIMUM_ALERT_MIN_DAYS = 1
export const MINIMUM_ALERT_MAX_DAYS = 3

/** The choices of the event form, in order; "" is no alert, the default. */
export const MINIMUM_ALERT_CHOICES: readonly { value: string; label: string }[] = [
  { value: "", label: "Aucune alerte" },
  { value: "1", label: "La veille" },
  { value: "2", label: "2 jours avant" },
  { value: "3", label: "3 jours avant" },
]

/** The select's value for a stored setting. */
export function minimumAlertValue(days: number | null | undefined): string {
  return days == null ? "" : String(days)
}

/** What a select's value saves: a number of days, or null (no alert, or an unknown value). */
export function minimumAlertDaysFrom(value: string): number | null {
  return value !== "" && MINIMUM_ALERT_CHOICES.some((c) => c.value === value) ? Number(value) : null
}

/** Emails leave between these local hours; outside them only for a shift that starts soon. */
export const MINIMUM_ALERT_FROM_HOUR = 7
export const MINIMUM_ALERT_UNTIL_HOUR = 21
const URGENT_MS = 12 * 3_600_000
const DAY_MS = 86_400_000

export type MinimumAlertShift = {
  id: string
  /** The stored local day, at midnight UTC. */
  date: Date
  startTime: string
  capacity: number
  minVolunteers: number | null
  /** Open to sign-ups: a shift the organiser closed or cancelled is never alerted about. */
  open: boolean
  /** Confirmed registrations only: a request still to decide does not make the shift safe. */
  active: number
  alerted: boolean
}

/**
 * Which shifts to alert about now, and which earlier alerts to forget: the shift is back at its
 * minimum, no longer has one, or moved out of the window, so a later drop alerts again.
 */
export function minimumAlertPlan<T extends MinimumAlertShift>(
  shifts: readonly T[],
  opts: { days: number; now: Date; timeZone: string },
): { alert: T[]; forget: T[] } {
  const { days, now, timeZone } = opts
  const lastDay = Date.parse(`${todayInZone(now, timeZone)}T00:00:00Z`) + days * DAY_MS
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now))
  const daytime = hour >= MINIMUM_ALERT_FROM_HOUR && hour < MINIMUM_ALERT_UNTIL_HOUR
  const alert: T[] = []
  const forget: T[] = []
  for (const s of shifts) {
    const startsIn = localDateTimeToUtc(s.date, s.startTime, timeZone).getTime() - now.getTime()
    if (startsIn <= 0) continue
    const min = effectiveMinimum(s)
    const due = s.open && min != null && s.active < min && s.date.getTime() <= lastDay
    if (due && !s.alerted && (daytime || startsIn <= URGENT_MS)) alert.push(s)
    if (!due && s.alerted) forget.push(s)
  }
  return { alert, forget }
}
