// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import type { SeriesPattern } from "./registration-series-copy"

/**
 * The monthly digest of a series (#1933, lot 4b): a person who chose « un récapitulatif chaque
 * mois » gets, from the 25th of the month before, one email per event listing her dates of the
 * coming month (« Tes créneaux de janvier »), instead of a reminder before each date. Dates the
 * series already holds come with their state; dates of the rule beyond the rolling window
 * (#1922) come apart, as dates to come, never as places. A month without any date sends nothing.
 *
 * Pure: no Prisma, no clock. The job is in src/lib/series-digest-job.ts.
 */

/** From this day of the month, in the organisation's zone, the digest of the next month is due. */
export const DIGEST_FROM_DAY = 25
/** And from this hour: a digest arrives in the morning, never at night. */
export const DIGEST_FROM_HOUR = 8

/** "YYYY-MM" of a day key "YYYY-MM-DD". */
export function monthOfDay(day: string): string {
  return day.slice(0, 7)
}

/** The month after "YYYY-MM". */
export function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`
}

/** First and last day keys of "YYYY-MM". */
export function monthDays(month: string): { first: string; last: string } {
  const [y, m] = month.split("-").map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { first: `${month}-01`, last: `${month}-${String(last).padStart(2, "0")}` }
}

function localParts(now: Date, timeZone: string): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ""
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) }
}

/**
 * The month whose digest is due now in this zone, or null. From the 25th at 8:00 to the end of
 * the month, the next month: a run missed on the 25th is caught up by the next one. Before the
 * 25th, nothing: a person who chooses the digest mid-month sees her dates on her page meanwhile.
 */
export function digestMonthDue(now: Date, timeZone: string): string | null {
  const { day, hour } = localParts(now, timeZone)
  const dom = Number(day.slice(8, 10))
  if (dom < DIGEST_FROM_DAY || (dom === DIGEST_FROM_DAY && hour < DIGEST_FROM_HOUR)) return null
  return nextMonth(monthOfDay(day))
}

/** « janvier »: the digest leaves a few days before its month, the year goes without saying. */
export function digestMonthName(month: string): string {
  return dateText(new Date(`${month}-15T12:00:00Z`), currentLocale(), { timeZone: "UTC", month: "long" })
}

/** A date of the digest: a place, a waiting list, a request, or a date to come (not produced yet). */
export type DigestState = "place" | "waiting" | "request" | "expected"

type DigestSeriesName = { pattern: SeriesPattern; roleName: string }

export type DigestSeriesInput = {
  /** « Chaque mardi · Accueil », as the other series emails write it. */
  title: string
  /** The same as data: the email writes its title in the reader's language (#648). */
  series?: DigestSeriesName
  /** The series' dates of the month it holds, with the registration's status now and its hours. */
  held: { day: string; status: string; hours: string }[]
  /** The rule's dates of the month the series will add when they open, with their hours. */
  expected: { day: string; hours: string }[]
}

/** `hours` only on a date whose hours differ from its section's (a permanence whose hours changed). */
export type DigestLine = { day: string; state: DigestState; hours?: string }
/** `hours`: those of the section's first date, « 17:00–20:00 ». */
export type DigestSection = { title: string; series?: DigestSeriesName; hours: string; lines: DigestLine[] }

/** A registration status as the digest says it; null when the date is no longer the person's. */
export function digestState(status: string): Exclude<DigestState, "expected"> | null {
  if (status === "active") return "place"
  if (status === "waiting" || status === "offered") return "waiting"
  if (status === "requested" || status === "unconfirmed") return "request"
  return null
}

/**
 * The sections of one digest, one per series, dates in order; a date held is never listed again
 * as to come. Null when no series has a date in the month: nothing is sent.
 */
export function digestSections(series: readonly DigestSeriesInput[]): DigestSection[] | null {
  const sections: DigestSection[] = []
  for (const s of series) {
    const dated: { day: string; state: DigestState; hours: string }[] = []
    const heldDays = new Set<string>()
    for (const h of s.held) {
      const state = digestState(h.status)
      heldDays.add(h.day)
      if (state) dated.push({ day: h.day, state, hours: h.hours })
    }
    for (const e of s.expected) if (!heldDays.has(e.day)) dated.push({ day: e.day, state: "expected", hours: e.hours })
    if (dated.length === 0) continue
    dated.sort((a, b) => a.day.localeCompare(b.day))
    const hours = dated[0].hours
    const lines = dated.map((d): DigestLine => (d.hours === hours ? { day: d.day, state: d.state } : { day: d.day, state: d.state, hours: d.hours }))
    sections.push({ title: s.title, ...(s.series ? { series: s.series } : {}), hours, lines })
  }
  sections.sort((a, b) => a.lines[0].day.localeCompare(b.lines[0].day) || a.title.localeCompare(b.title))
  return sections.length > 0 ? sections : null
}

/**
 * Whether a scheduled pass emails what it added (#1933): a predictable date given a place needs no
 * email (the person has her page, her calendar, and her reminder choice); a date refused or put on
 * the waiting list does.
 */
export function routineRecapNeeded(outcome: string): boolean {
  return outcome === "refused" || outcome === "waiting"
}
