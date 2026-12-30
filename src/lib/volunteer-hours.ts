// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Counting rules for volunteer hours, shared by the volunteer certificate (#556) and the
 * post-event summary / hours-by-volunteer export (#557): only `active` registrations on a shift
 * that was never cancelled count; attested = a recorded presence (`checkedInAt`); planned = a
 * confirmed shift without one; a shift belongs to a period by its local start date
 * (`Shift.date` already stores that calendar day, see ics.ts); durations are real instants in the
 * organisation's time zone via `shiftInstants`, so night shifts and DST changes count right.
 *
 * Pure: no Prisma import (this runs through pages and, eventually, client-shared code — see
 * src/lib/ics.ts and src/lib/workload.ts for the same discipline). Three layers, reused as a
 * whole or in parts by #557:
 *   1. `volunteerHourEntries` — one entry per counted registration (per-registration hours);
 *   2. `eventHourSummaries` — grouped per event (per-event aggregation, roles, shift count, the
 *      "no check-in at all" flag);
 *   3. `defaultPeriod` / `withinPeriod` — the shared period filter.
 *
 * #557 adds a fourth layer on top, without touching the three above (the certificate keeps its own,
 * differently-named field for its own split, `EventHourSummary.plannedWithoutPresenceMinutes`):
 *   4. `pastEntries` / `splitMinutes` / `lastParticipation` / `memberHourTotals` for the members
 *      list and the "hours by volunteer" export, and `returningVolunteerIds` for the event summary's
 *      first-time/returning split. Everywhere here (and in event-summary.ts), "planned hours" means
 *      every counted minute, attested or not — the total a volunteer was slated for — and "attested
 *      hours" is the recorded-presence *subset* of it: attested ≤ planned, always (owner decision,
 *      #557). That is a different meaning from the certificate's own
 *      `plannedWithoutPresenceMinutes`, which is deliberately a non-overlapping complement
 *      ("planned, as opposed to attested") for its own table — the field name says so, so the two
 *      are never confused by a shared `plannedMinutes` name.
 *
 * Left before the end (#1141, second PR): a `left_early` registration is a recorded participation
 * whose duration is unknown. It is never attested, and no worked duration is ever derived from its
 * arrival (`checkedInAt`), from `attendanceAt` or from the shift's times; the shift's own duration
 * stays the plan's (`minutes`), because it still counts in planned hours exactly as before. It is
 * never counted as "planned without presence" either, and is reported apart as a count of
 * participations ended before the end (`endedEarlyCount`). It IS a participation for "last
 * participation" purposes.
 *
 * Parallel time (#986): a role « Cumulable avec un autre créneau » lets one person hold two shifts
 * at the same time. Every per-person total here is the union of that person's shift instants, never
 * their sum (`personMinutes`), so the time is counted once; per-shift lines (one entry, one export
 * row) keep each shift's own duration, and an event's total is the sum of its volunteers' totals.
 */
import { isVolunteering } from "./event-kind"
import { shiftInstants } from "./ics"
import { unionLength, type Interval } from "./interval-union"
import { attendanceStateOf } from "./attendance-state"
import { isoDay as dayOf } from "./iso-day"

export type HourRegistration = {
  id: string
  /** Only needed by callers that mix several volunteers in one list (event summary, period export). */
  volunteerId?: string
  status: string
  checkedInAt: Date | null
  /** "left_early" when the person came and left before the end (#1141); null or missing otherwise. */
  attendanceStatus?: string | null
  /** A place held outside volunteering (#1929). Required, so a query that forgets to select it does
   * not compile: the hours of an employee would silently count as volunteering. */
  outsideVolunteering: boolean
  shift: {
    id: string
    roleName: string
    label: string
    /** "YYYY-MM-DD" or a Date at midnight UTC for that calendar day — see ics.ts. */
    date: string | Date
    startTime: string
    endTime: string
    status: string
  }
  /** `kind`: an activity (#2049) gives no volunteer hours. Required for the same reason. */
  event: { id: string; title: string; kind: string }
}

export type Period = { from: string; to: string }

export type HourEntry = {
  registrationId: string
  /** Carried over from `HourRegistration.volunteerId` when the caller set it. */
  volunteerId?: string
  eventId: string
  eventTitle: string
  shiftId: string
  roleName: string
  label: string
  /** Local calendar day the shift starts on, "YYYY-MM-DD". */
  localDate: string
  minutes: number
  /** A recorded presence (`checkedInAt`), as opposed to a confirmed shift with none. A
   * left-early participation is not attested: its duration is unknown. */
  attested: boolean
  /** Came and left before the end (#1141): a participation whose duration is unknown. Counted in
   * planned hours, never in attested ones nor in "planned without presence", and reported as a
   * count of participations, never as hours. */
  endedEarly: boolean
  /** The shift's real instants (ms since epoch), for the union of a person's time (#986). Set by
   * `volunteerHourEntries`; an entry without them counts its `minutes` as time of its own. */
  startMs?: number
  endMs?: number
}

export type EventHourSummary = {
  eventId: string
  eventTitle: string
  /** Distinct role/label names, in the order first met, for display ("poste · variante"). */
  roles: string[]
  shiftsCount: number
  attestedMinutes: number
  /** Confirmed shifts with NO recorded presence only — the complement of attestedMinutes, not the
   * total (contrast `splitMinutes`'s `plannedMinutes`, below, which is the total). Named
   * differently from that one on purpose: the certificate's own table shows this as "heures
   * planifiées (sans présence)", a second, non-overlapping column next to attestedMinutes. */
  plannedWithoutPresenceMinutes: number
  /** Participations ended before the end (#1141): a count, never hours. */
  endedEarlyCount: number
  /** No shift of this event (within the entries given) has a recorded presence, early departure
   * included (it is a recorded presence, even though its hours are not attested). */
  noCheckIn: boolean
}

/**
 * Only `active` registrations on a shift that was never cancelled count (owner decisions on #556),
 * and never a place held outside volunteering (#1929), nor any of an activity (#2049).
 */
export function registrationCounts(r: Pick<HourRegistration, "status" | "shift" | "outsideVolunteering" | "event">): boolean {
  return r.status === "active" && r.shift.status !== "cancelled" && !r.outsideVolunteering && isVolunteering(r.event)
}

export function withinPeriod(localDate: string, period: Period): boolean {
  return localDate >= period.from && localDate <= period.to
}

/** Today as a local "YYYY-MM-DD" in the organisation's time zone. */
export function localToday(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return `${get("year")}-${get("month")}-${get("day")}`
}

/** Last 12 months ending today, in the organisation's time zone, as local "YYYY-MM-DD" bounds. */
export function defaultPeriod(now: Date, timeZone: string): Period {
  const to = localToday(now, timeZone)
  // The same day a year before, on the text (#1801): from 29 February, Date's year change rolled
  // over to 1 March and the period lost a day; it starts on 28 February instead.
  const [y, m, d] = to.split("-")
  const from = `${Number(y) - 1}-${m}-${m === "02" && d === "29" ? "28" : d}`
  return { from, to }
}

/**
 * One entry per registration that counts and falls within the period (or every counted
 * registration, if no period is given). Minutes are the real duration of the shift's instants in
 * `timeZone` — a 22:00–02:00 shift is 240 minutes, a shift across a DST change its real duration.
 */
export function volunteerHourEntries(registrations: HourRegistration[], timeZone: string, period?: Period): HourEntry[] {
  const entries: HourEntry[] = []
  for (const r of registrations) {
    if (!registrationCounts(r)) continue
    const localDate = dayOf(r.shift.date)
    if (period && !withinPeriod(localDate, period)) continue
    const { start, end } = shiftInstants(r.shift, timeZone)
    const minutes = Math.round((end.getTime() - start.getTime()) / 60_000)
    const endedEarly = attendanceStateOf(r) === "left_early"
    entries.push({
      registrationId: r.id,
      volunteerId: r.volunteerId,
      eventId: r.event.id,
      eventTitle: r.event.title,
      shiftId: r.shift.id,
      roleName: r.shift.roleName,
      label: r.shift.label,
      localDate,
      minutes,
      // A left-early participation keeps `checkedInAt` for the timeline and the export, but its
      // duration is unknown: it attests no hour (owner decision, #1141).
      attested: r.checkedInAt != null && !endedEarly,
      endedEarly,
      startMs: start.getTime(),
      endMs: end.getTime(),
    })
  }
  return entries.sort((a, b) => a.localDate.localeCompare(b.localDate) || a.eventTitle.localeCompare(b.eventTitle, "fr"))
}

const shiftName = (e: { roleName: string; label: string }) => (e.label && e.label !== e.roleName ? `${e.roleName} (${e.label})` : e.roleName)

/** Entries grouped per event, in the order events first appear (chronological, since entries are sorted by date). */
export function eventHourSummaries(entries: HourEntry[]): EventHourSummary[] {
  const order: string[] = []
  const byEvent = new Map<string, HourEntry[]>()
  for (const e of entries) {
    if (!byEvent.has(e.eventId)) {
      byEvent.set(e.eventId, [])
      order.push(e.eventId)
    }
    byEvent.get(e.eventId)!.push(e)
  }
  return order.map((eventId) => {
    const list = byEvent.get(eventId)!
    const roles = [...new Set(list.map(shiftName))]
    const withPresence = list.filter((e) => e.attested || e.endedEarly)
    return {
      eventId,
      eventTitle: list[0].eventTitle,
      roles,
      shiftsCount: list.length,
      // Parallel time once (#986): the attested union, then what the other shifts add to it.
      attestedMinutes: personMinutes(list.filter((e) => e.attested)),
      // Left-early shifts are excluded from this complement as well (#1141): they are recorded
      // participations, reported by `endedEarlyCount`, never "planned without presence".
      plannedWithoutPresenceMinutes: personMinutes(list) - personMinutes(withPresence),
      endedEarlyCount: list.filter((e) => e.endedEarly).length,
      // An early departure is a recorded presence: never "présences non saisies".
      noCheckIn: withPresence.length === 0,
    }
  })
}

/**
 * Minutes given by the people of `entries` (#986): for each volunteer (`volunteerId`, or one person
 * when it is not set), the union of their shift instants, so two shifts held at the same time count
 * their common time once; then the sum over the volunteers.
 */
export function personMinutes(entries: HourEntry[]): number {
  const byPerson = new Map<string, HourEntry[]>()
  for (const e of entries) byPerson.set(e.volunteerId ?? "", [...(byPerson.get(e.volunteerId ?? "") ?? []), e])
  let total = 0
  for (const list of byPerson.values()) {
    const intervals: Interval[] = []
    for (const e of list) {
      if (e.startMs != null && e.endMs != null) intervals.push({ start: e.startMs, end: e.endMs })
      else total += e.minutes
    }
    total += Math.round(unionLength(intervals) / 60_000)
  }
  return total
}

export const totalMinutes = (entries: HourEntry[], attestedOnly: boolean): number =>
  personMinutes(entries.filter((e) => !attestedOnly || e.attested))

/**
 * Totals of the certificate table (#556), parallel time once over all its events (#986). A
 * left-early participation attests no minute and is not "planned without presence" either: it is
 * counted apart (`endedEarlyCount`) and named after the total (#1141).
 */
export function certificateTotals(entries: HourEntry[]): { attestedMinutes: number; plannedWithoutPresenceMinutes: number; endedEarlyCount: number } {
  const attestedMinutes = personMinutes(entries.filter((e) => e.attested))
  const withPresence = entries.filter((e) => e.attested || e.endedEarly)
  return {
    attestedMinutes,
    plannedWithoutPresenceMinutes: personMinutes(entries) - personMinutes(withPresence),
    endedEarlyCount: entries.filter((e) => e.endedEarly).length,
  }
}

/** Some of these shifts of one person ran at the same time (#986): their totals count it once. */
export function hasParallelShifts(entries: HourEntry[]): boolean {
  return personMinutes(entries) < entries.reduce((n, e) => n + e.minutes, 0)
}

/** Entries whose shift starts on or before `today` ("YYYY-MM-DD", local) — #557: a future, merely
 * confirmed shift is not yet "planned hours given", it just hasn't happened. */
export function pastEntries(entries: HourEntry[], today: string): HourEntry[] {
  return entries.filter((e) => e.localDate <= today)
}

/**
 * Planned and attested minutes of a set of entries (#557, owner decision): planned = every
 * counted minute, attested or not (the total a volunteer was slated for); attested = the subset of
 * it with a recorded presence. So attested ≤ planned always, never a separate, non-overlapping
 * bucket — a volunteer present at every shift shows attested == planned, not attested with 0
 * planned. Used by the members list, the "hours by volunteer" export and the event summary
 * (#557); the certificate keeps its own, differently-named, non-overlapping split in
 * `eventHourSummaries` (`EventHourSummary.plannedWithoutPresenceMinutes`).
 */
export function splitMinutes(entries: HourEntry[]): { plannedMinutes: number; attestedMinutes: number } {
  return { plannedMinutes: totalMinutes(entries, false), attestedMinutes: totalMinutes(entries, true) }
}

export type LastParticipation = {
  /** Local date of the most recent counted entry, confirmed or attested. */
  lastShiftDate: string | null
  /** Local date of the most recent entry with a recorded presence. */
  lastPresenceDate: string | null
}

/** The most recent shift date and the most recent presence date among `entries` (#557). A
 * left-early shift IS a participation: the arrival was recorded, so it counts for both. Null when
 * there is none of either kind — distinct from "today", never confused with it by a caller. */
export function lastParticipation(entries: HourEntry[]): LastParticipation {
  const maxDate = (list: HourEntry[]): string | null =>
    list.reduce<string | null>((max, e) => (max === null || e.localDate > max ? e.localDate : max), null)
  return { lastShiftDate: maxDate(entries), lastPresenceDate: maxDate(entries.filter((e) => e.attested || e.endedEarly)) }
}

/**
 * The hour columns of the members list, from every confirmed shift of the member: « Heures
 * prévues » counts past AND upcoming shifts (a member signed up for next month is never « — »),
 * « Heures attestées » the subset with a recorded presence (an upcoming shift has none), both with
 * parallel shifts counted once (#986). « Dernière participation » stays on the past shifts only:
 * an upcoming shift is not a participation yet.
 */
export function memberListHours(entries: HourEntry[], today: string): { plannedMinutes: number; attestedMinutes: number; endedEarlyCount: number } & LastParticipation {
  const past = pastEntries(entries, today)
  return { ...splitMinutes(entries), endedEarlyCount: past.filter((e) => e.endedEarly).length, ...lastParticipation(past) }
}

export type MemberHourTotals = {
  volunteerId: string
  eventsCount: number
  shiftsCount: number
  plannedMinutes: number
  attestedMinutes: number
  /** Participations ended before the end (#1141): a count, never hours. */
  endedEarlyCount: number
}

/** Entries of several volunteers, grouped per `volunteerId` (#557: the "hours by volunteer" export).
 * `entries` must already carry `volunteerId` (set it on the `HourRegistration`s before calling
 * `volunteerHourEntries`). Order follows each volunteer's first entry. */
export function memberHourTotals(entries: HourEntry[]): MemberHourTotals[] {
  const order: string[] = []
  const byVolunteer = new Map<string, HourEntry[]>()
  for (const e of entries) {
    const id = e.volunteerId
    if (!id) continue
    if (!byVolunteer.has(id)) {
      byVolunteer.set(id, [])
      order.push(id)
    }
    byVolunteer.get(id)!.push(e)
  }
  return order.map((volunteerId) => {
    const list = byVolunteer.get(volunteerId)!
    const { plannedMinutes, attestedMinutes } = splitMinutes(list)
    return { volunteerId, eventsCount: new Set(list.map((e) => e.eventId)).size, shiftsCount: list.length, plannedMinutes, attestedMinutes, endedEarlyCount: list.filter((e) => e.endedEarly).length }
  })
}

export type VolunteerEventRecord = { volunteerId: string; eventId: string; eventStart: Date }

/**
 * Volunteer ids that are "returning" for `eventId` (#557): among `records` — every counted
 * registration across the whole organisation — at least one is for a *different* event whose
 * start is strictly before `eventStart`. Everyone else (never registered elsewhere, or only on
 * events starting on or after this one) is first-time for this event.
 */
export function returningVolunteerIds(records: VolunteerEventRecord[], eventId: string, eventStart: Date): Set<string> {
  const ids = new Set<string>()
  for (const r of records) {
    if (r.eventId === eventId) continue
    if (r.eventStart.getTime() < eventStart.getTime()) ids.add(r.volunteerId)
  }
  return ids
}
