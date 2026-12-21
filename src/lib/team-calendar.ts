// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The organisers' calendar subscription (#1938): every event of the organisation in the team's
 * own calendar, without copying dates by hand. Pure: rows in, iCalendar text out.
 *
 * One entry per event and local day (the day a shift starts, in the organisation's time zone), from
 * the first shift's start to the last shift's end: a festival with eighty shifts a day stays one
 * line in the calendar. The entry says the fill (« 14/20 places »), its description lists each
 * shift with its own fill. No volunteer name, email or phone: calendar services keep and share
 * the address. Entries are « transparent » (they never mark the organiser as busy) and link to the
 * event's admin page. Drafts are named so; archived events and cancelled shifts are left out.
 */
import { icsEscape, icsFold, shiftInstants, stamp } from "./ics"
import { isoDay } from "./iso-day"
import { siteName } from "./site"

export type TeamCalendarEvent = { id: string; title: string; publicStatus: string; location: string | null }

export type TeamCalendarShift = {
  id: string
  eventId: string
  roleName: string
  label: string
  date: string | Date
  startTime: string
  endTime: string
  status: string
  capacity: number
  /** Active registrations on the shift. */
  filled: number
}

/** Days kept before today: the last month stays visible, older days drop out of the feed. */
export const TEAM_CALENDAR_PAST_DAYS = 30
/** Shifts listed in one entry's description before « … et N autres créneaux ». */
export const TEAM_CALENDAR_MAX_LINES = 40

const shiftName = (s: Pick<TeamCalendarShift, "roleName" | "label">) => (s.label && s.label !== s.roleName ? `${s.roleName} · ${s.label}` : s.roleName)
const places = (filled: number, capacity: number) => `${filled}/${capacity} ${capacity > 1 ? "places" : "place"}`

export type TeamCalendarEntry = {
  uid: string
  eventId: string
  day: string
  summary: string
  description: string
  location: string | null
  start: Date
  end: Date
}

/** The entries, one per event and local day, oldest first. `fromDay` ("YYYY-MM-DD") drops older days. */
export function teamCalendarEntries(
  events: readonly TeamCalendarEvent[],
  shifts: readonly TeamCalendarShift[],
  opts: { timeZone: string; fromDay: string; host: string },
): TeamCalendarEntry[] {
  const byId = new Map(events.filter((e) => e.publicStatus !== "archived").map((e) => [e.id, e]))
  const groups = new Map<string, { event: TeamCalendarEvent; day: string; shifts: (TeamCalendarShift & { start: Date; end: Date })[] }>()
  for (const s of shifts) {
    const event = byId.get(s.eventId)
    if (!event || s.status === "cancelled") continue
    const day = isoDay(s.date)
    if (day < opts.fromDay) continue
    const { start, end } = shiftInstants(s, opts.timeZone)
    const key = `${s.eventId}|${day}`
    if (!groups.has(key)) groups.set(key, { event, day, shifts: [] })
    groups.get(key)!.shifts.push({ ...s, start, end })
  }
  const entries: TeamCalendarEntry[] = []
  for (const { event, day, shifts: list } of groups.values()) {
    list.sort((a, b) => a.start.getTime() - b.start.getTime() || shiftName(a).localeCompare(shiftName(b), "fr"))
    const filled = list.reduce((n, s) => n + Math.min(s.filled, s.capacity), 0)
    const capacity = list.reduce((n, s) => n + s.capacity, 0)
    const draft = event.publicStatus === "draft" ? " (brouillon)" : ""
    const lines = list.slice(0, TEAM_CALENDAR_MAX_LINES).map((s) => `${s.startTime}–${s.endTime} ${shiftName(s)} · ${s.filled}/${s.capacity}`)
    if (list.length > TEAM_CALENDAR_MAX_LINES) lines.push(`… et ${list.length - TEAM_CALENDAR_MAX_LINES} autres créneaux`)
    entries.push({
      uid: `team-${event.id}-${day}@${opts.host}`,
      eventId: event.id,
      day,
      summary: `${event.title}${draft} · ${places(filled, capacity)}`,
      description: [`${list.length} ${list.length > 1 ? "créneaux" : "créneau"}, ${places(filled, capacity)} prises :`, ...lines].join("\n"),
      location: event.location?.trim() || null,
      start: new Date(Math.min(...list.map((s) => s.start.getTime()))),
      end: new Date(Math.max(...list.map((s) => s.end.getTime()))),
    })
  }
  return entries.sort((a, b) => a.start.getTime() - b.start.getTime() || a.summary.localeCompare(b.summary, "fr"))
}

const REVISION_EPOCH = Date.UTC(2025, 0, 1)

/**
 * The feed. SEQUENCE and DTSTAMP come from the moment the feed is made, not from the rows: a
 * registration or a deleted shift does not touch the event's dates, and a revision taken from the
 * rows could go backwards. A higher SEQUENCE on each fetch only tells the calendar to take the
 * entry as it is now, which is what a subscription does anyway.
 */
export function buildTeamCalendar(
  entries: readonly TeamCalendarEntry[],
  opts: { calendarName: string; refreshHours: number; now: Date; eventUrl: (eventId: string) => string },
): string {
  const sequence = Math.max(0, Math.floor((opts.now.getTime() - REVISION_EPOCH) / 1000))
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${siteName()}//Agenda de l'organisation//FR`,
    "CALSCALE:GREGORIAN",
    `NAME:${icsEscape(opts.calendarName)}`,
    `X-WR-CALNAME:${icsEscape(opts.calendarName)}`,
    `REFRESH-INTERVAL;VALUE=DURATION:PT${opts.refreshHours}H`,
    `X-PUBLISHED-TTL:PT${opts.refreshHours}H`,
  ]
  for (const e of entries) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp(opts.now)}`,
      `DTSTART:${stamp(e.start)}`,
      `DTEND:${stamp(e.end)}`,
      `SEQUENCE:${sequence}`,
      "STATUS:CONFIRMED",
      "TRANSP:TRANSPARENT",
      `SUMMARY:${icsEscape(e.summary)}`,
      `DESCRIPTION:${icsEscape(e.description)}`,
      `URL:${opts.eventUrl(e.eventId)}`,
    )
    if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`)
    lines.push("END:VEVENT")
  }
  lines.push("END:VCALENDAR")
  return lines.map(icsFold).join("\r\n") + "\r\n"
}
