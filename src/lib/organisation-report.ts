// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The organisation's activity report over a period, per event (#1939): what an association tells
 * its funders once a year. One line per event with a counted shift in the period, then the total.
 *
 * Pure: no Prisma, no clock. Same counting rules as the volunteer certificate and the « hours by
 * volunteer » export (src/lib/volunteer-hours.ts): active registrations on a shift never cancelled,
 * a shift belongs to the period by its local start day, a left-early participation is a count and
 * never hours, two shifts one person held at the same time count their common time once. An
 * event's hours are the sum of its volunteers' time on it; the total is each person's time over the
 * whole period, so a person on two overlapping shifts of two events is counted once there.
 */

import { currentLocale } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { csvDocument, valueColumns, type ExportTexts } from "./data-export"
import { csvAmount, hoursValuation, type VolunteerHourRate } from "./volunteer-hour-value"
import { personMinutes, splitMinutes, type HourEntry } from "./volunteer-hours"
import { compareCodeUnits } from "@/lib/sort-order"

/** The sentences of messages/fr/members/members-report.json. */
type ReportTexts = ReturnType<typeof useTranslations<"membersReport">>

export type ReportEvent = {
  id: string
  title: string
  location: string | null
  /** Calendar days, "YYYY-MM-DD". */
  startDate: string
  endDate: string
}

export type ReportLine = {
  event: ReportEvent
  /** Distinct people with a counted shift of this event in the period. */
  volunteers: number
  /** Shifts of the event with at least one counted registration in the period. */
  shifts: number
  /** Counted registrations: one person on one shift. */
  participations: number
  plannedMinutes: number
  attestedMinutes: number
  endedEarlyCount: number
  /** First and last local day of its counted shifts in the period. */
  firstDay: string
  lastDay: string
}

export type OrganisationReport = {
  lines: ReportLine[]
  total: {
    events: number
    /** Distinct people over the whole period: never the sum of the lines. */
    volunteers: number
    shifts: number
    participations: number
    plannedMinutes: number
    attestedMinutes: number
    endedEarlyCount: number
  }
  /** The lines' hours add up to more than the total: someone held shifts of two events at once. */
  overlapAcrossEvents: boolean
}

/** `entries` must carry `volunteerId` (set on the registrations before `volunteerHourEntries`). */
export function organisationReport(entries: HourEntry[], events: readonly ReportEvent[]): OrganisationReport {
  const byEvent = new Map<string, HourEntry[]>()
  for (const e of entries) byEvent.set(e.eventId, [...(byEvent.get(e.eventId) ?? []), e])
  const meta = new Map(events.map((e) => [e.id, e]))

  const lines: ReportLine[] = []
  for (const [eventId, list] of byEvent) {
    const event = meta.get(eventId)
    if (!event) continue
    const days = list.map((e) => e.localDate).sort(compareCodeUnits)
    lines.push({
      event,
      volunteers: new Set(list.map((e) => e.volunteerId ?? "")).size,
      shifts: new Set(list.map((e) => e.shiftId)).size,
      participations: list.length,
      ...splitMinutes(list),
      endedEarlyCount: list.filter((e) => e.endedEarly).length,
      firstDay: days[0],
      lastDay: days[days.length - 1],
    })
  }
  lines.sort((a, b) => a.firstDay.localeCompare(b.firstDay) || a.event.title.localeCompare(b.event.title, "fr"))

  const counted = entries.filter((e) => meta.has(e.eventId))
  const total = {
    events: lines.length,
    volunteers: new Set(counted.map((e) => e.volunteerId ?? "")).size,
    shifts: lines.reduce((n, l) => n + l.shifts, 0),
    participations: lines.reduce((n, l) => n + l.participations, 0),
    ...splitMinutes(counted),
    endedEarlyCount: lines.reduce((n, l) => n + l.endedEarlyCount, 0),
  }
  const summed = lines.reduce((n, l) => n + l.plannedMinutes, 0)
  return { lines, total, overlapAcrossEvents: summed > personMinutes(counted) }
}

const hours = (minutes: number) => Math.round((minutes / 60) * 100) / 100

const frDay = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`

/** « 12.03.2026 » or « 12.03.2026 – 14.03.2026 ». */
export function reportDays(first: string, last: string): string {
  return first === last ? frDay(first) : `${frDay(first)} – ${frDay(last)}`
}

const REPORT_COLUMNS = ["event", "place", "dates", "volunteers", "shifts", "participations", "planned", "attested", "endedEarly"] as const

/**
 * The CSV (UTF-8, semicolons, like every export). With an hourly rate, the estimated value of the
 * planned and attested hours, the rate and the currency, on each line and on the total.
 */
export function organisationReportCsv(t: ExportTexts, report: OrganisationReport, rate?: VolunteerHourRate | null): string {
  const header = REPORT_COLUMNS.map((c) => t(`report.${c}`))
  const row = (l: ReportLine): unknown[] => [
    l.event.title, l.event.location ?? "", reportDays(l.firstDay, l.lastDay), l.volunteers, l.shifts, l.participations,
    hours(l.plannedMinutes), hours(l.attestedMinutes), l.endedEarlyCount,
  ]
  const sum = report.total
  const totalRow: unknown[] = [t("report.total", { count: sum.events }), "", "", sum.volunteers, sum.shifts, sum.participations, hours(sum.plannedMinutes), hours(sum.attestedMinutes), sum.endedEarlyCount]
  if (!rate) return csvDocument(header, [...report.lines.map(row), totalRow])
  const money = (m: { plannedMinutes: number; attestedMinutes: number }) => {
    const v = hoursValuation(m, rate)
    return [csvAmount(v.plannedCents), csvAmount(v.attestedCents), csvAmount(rate.cents), rate.currency]
  }
  return csvDocument(
    [...header, ...valueColumns(t)],
    [...report.lines.map((l) => [...row(l), ...money(l)]), [...totalRow, ...money(sum)]],
  )
}

const longDay = (iso: string) =>
  dateText(new Date(`${iso}T00:00:00Z`), currentLocale(), { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })

/** « 3 mars 2026 » or « du 12 juin 2026 au 13 juin 2026 », for the printable report. */
export function reportDaysLong(t: ReportTexts, first: string, last: string): string {
  return first === last ? longDay(first) : t("days", { from: longDay(first), to: longDay(last) })
}

/** « Du 1er janvier 2026 au 31 décembre 2026 ». */
export const reportPeriodLabel = (t: ReportTexts, from: string, to: string): string => t("periodLabel", { from: longDay(from), to: longDay(to) })

/** Hours as « 412 h » or « 3 h 30 », with non-breaking spaces. */
export function reportHours(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const text = h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`
  return text.replace(/ /g, "\u00a0")
}

/**
 * The opening sentence: « 14 événements, 38 bénévoles différents, 412 h prévues dont 287 h
 * attestées. » With a rate: « Valeur estimée des heures attestées : 7 175,00 € (25,00 € de l'heure). »
 */
export function reportSummary(t: ReportTexts, report: OrganisationReport, money?: { attested: string; rate: string } | null): string {
  const { events, volunteers, plannedMinutes, attestedMinutes } = report.total
  const values = { events, volunteers, planned: reportHours(plannedMinutes), attested: reportHours(attestedMinutes) }
  return money ? t("summaryWithValue", { ...values, value: money.attested, rate: money.rate }) : t("summary", values)
}
