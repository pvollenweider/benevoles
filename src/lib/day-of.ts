// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Jour J » (#561): the day-of view of an event on a phone. Which shifts are running or about to
 * start, who is expected on each, who has arrived. Pure: the page reads the facts through the
 * org-scoped client and decides `now`; the board component only filters and toggles presences.
 *
 * Times are wall-clock times of the organization's zone (#344). A shift dated yesterday that runs
 * past midnight (22:00 to 02:00) is still in progress this morning: phases are decided on real
 * instants (shiftInstants), never on the shift's date alone, so DST days are handled too.
 */

import { shiftInstants } from "./ics"
import { crossesMidnight } from "./gantt-utils"
import { fmtHour } from "./registrations-list"
import { fold } from "./text-fold"
import { SECTOR_FILTER_PARAM } from "./sector-filter"
import { attendanceStateOf, type AttendanceState, type AttendanceTransition } from "./attendance-state"

/** « Dans les prochaines heures »: fixed by the owner (#561), not a setting. */
export const DAY_OF_WINDOW_HOURS = 3

export type DayOfPerson = {
  registrationId: string
  firstName: string
  lastName: string
  /** contactPhone(): the registration's phone first, else the profile's. */
  phone: string | null
  /** ISO instant of the check-in, null when not marked present. */
  checkedInAt: string | null
  /** "absent" or "left_early" when an organizer recorded it; null otherwise (#1141). */
  attendanceStatus?: string | null
  /** A place held outside volunteering (#1929). */
  outsideVolunteering?: boolean
}

export type DayOfShift = {
  id: string
  roleName: string
  label: string
  /** "YYYY-MM-DD", the calendar day the shift starts on. */
  date: string
  startTime: string
  endTime: string
  capacity: number
  /** Role order of the event (Shift.displayOrder, shared per role). */
  displayOrder?: number
  contactName: string | null
  contactPhone: string | null
  /** Confirmed (active) registrations only. */
  people: DayOfPerson[]
}

/**
 * Where a shift stands at `now`: running, starting within the window, already over today, or
 * starting later today (beyond the window). Null for anything else (another day).
 */
export type DayOfPhase = "in_progress" | "upcoming" | "earlier" | "later"

/** Calendar day "YYYY-MM-DD" of an instant in `timeZone`. */
export function localDay(instant: Date, timeZone: string): string {
  return instant.toLocaleDateString("sv-SE", { timeZone })
}

export function shiftPhase(
  shift: Pick<DayOfShift, "date" | "startTime" | "endTime">,
  now: Date,
  timeZone: string,
  windowHours: number = DAY_OF_WINDOW_HOURS,
): DayOfPhase | null {
  const { start, end } = shiftInstants(shift, timeZone)
  const t = now.getTime()
  if (start.getTime() <= t && t < end.getTime()) return "in_progress"
  if (start.getTime() > t && start.getTime() <= t + windowHours * 3_600_000) return "upcoming"
  const today = localDay(now, timeZone)
  // Over, and ended today: a night shift that ended at 02:00 this morning counts, one that ended
  // at midnight sharp belongs to yesterday.
  if (end.getTime() <= t && localDay(new Date(end.getTime() - 1), timeZone) === today) return "earlier"
  if (start.getTime() > t && shift.date === today) return "later"
  return null
}

/** Whether `now` falls on one of the event's days, in the organization's zone. */
export function isEventDay(event: { startDate: string; endDate: string }, now: Date, timeZone: string): boolean {
  const today = localDay(now, timeZone)
  return today >= event.startDate.slice(0, 10) && today <= event.endDate.slice(0, 10)
}

/**
 * The stored shift dates (UTC midnights) worth loading at `now`: yesterday's night shifts to the
 * window past midnight, in any zone. Two days around the UTC day cover every offset (±14 h);
 * shiftPhase does the exact selection.
 */
export function dayOfDateRange(now: Date): { from: Date; to: Date } {
  const day = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`)
  return { from: new Date(day - 2 * 86_400_000), to: new Date(day + 2 * 86_400_000) }
}

/** Phases whose people the board lists; shifts later today are only counted (`laterCount`). */
const LISTED_PHASES: ReadonlySet<DayOfPhase> = new Set(["in_progress", "upcoming", "earlier"])

/**
 * Whether the board read at `now` lists this shift's people: not cancelled, stored on a date
 * dayOfDateRange loads, and running, starting within the window or over earlier today. The
 * front-desk account records attendance only on these shifts (#1142), the ones its board shows.
 */
export function isListedOnDayOfBoard(
  shift: { date: Date; startTime: string; endTime: string; status?: string | null },
  now: Date,
  timeZone: string,
  windowHours: number = DAY_OF_WINDOW_HOURS,
): boolean {
  if (shift.status === "cancelled") return false
  const range = dayOfDateRange(now)
  const t = shift.date.getTime()
  if (!(t >= range.from.getTime() && t <= range.to.getTime())) return false
  const phase = shiftPhase({ date: shift.date.toISOString().slice(0, 10), startTime: shift.startTime, endTime: shift.endTime }, now, timeZone, windowHours)
  return phase !== null && LISTED_PHASES.has(phase)
}

/** Shifts starting at the same instant, in role order. */
export type DayOfGroup = { key: string; date: string; startTime: string; shifts: DayOfShift[] }

export type DayOfBoard = {
  inProgress: DayOfGroup[]
  upcoming: DayOfGroup[]
  /** Over earlier today: shown collapsed. */
  earlier: DayOfGroup[]
  /** Shifts later today, beyond the window: only counted. */
  laterCount: number
}

export const dayOfShiftOrder = (a: DayOfShift, b: DayOfShift) =>
  (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.roleName.localeCompare(b.roleName, "fr") || a.label.localeCompare(b.label, "fr")

/** Groups by start time (date and hour), earliest first, then role order inside each group. */
export function groupByStart(shifts: DayOfShift[]): DayOfGroup[] {
  const groups = new Map<string, DayOfGroup>()
  for (const s of shifts) {
    const key = `${s.date}T${s.startTime}`
    const g = groups.get(key) ?? { key, date: s.date, startTime: s.startTime, shifts: [] }
    g.shifts.push(s)
    groups.set(key, g)
  }
  return [...groups.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((g) => ({ ...g, shifts: [...g.shifts].sort(dayOfShiftOrder) }))
}

export function dayOfBoard(shifts: DayOfShift[], now: Date, timeZone: string, windowHours: number = DAY_OF_WINDOW_HOURS): DayOfBoard {
  const by: Record<DayOfPhase, DayOfShift[]> = { in_progress: [], upcoming: [], earlier: [], later: [] }
  for (const s of shifts) {
    const phase = shiftPhase(s, now, timeZone, windowHours)
    if (phase) by[phase].push(s)
  }
  // The listed groups are LISTED_PHASES (isListedOnDayOfBoard); `later` is only counted.
  return {
    inProgress: groupByStart(by.in_progress),
    upcoming: groupByStart(by.upcoming),
    earlier: groupByStart(by.earlier),
    laterCount: by.later.length,
  }
}

/**
 * The board with a shift added, at once (#1304): the day-of page shows a need created from the
 * board without waiting for the next poll. A shift starting more than the window later is only
 * counted (`laterCount`), as the board does. A shift already listed is left as it is.
 */
export function addShiftToBoard(board: DayOfBoard, shift: DayOfShift, now: Date, timeZone: string): { board: DayOfBoard; phase: DayOfPhase | null } {
  const phase = shiftPhase(shift, now, timeZone)
  if (!phase) return { board, phase: null }
  const listed = (groups: DayOfGroup[]) => groups.some((g) => g.shifts.some((s) => s.id === shift.id))
  if (listed(board.inProgress) || listed(board.upcoming) || listed(board.earlier)) return { board, phase }
  if (phase === "later") {
    return { board: { ...board, laterCount: board.laterCount + 1 }, phase }
  }
  const key = `${shift.date}T${shift.startTime}`
  const list = phase === "in_progress" ? board.inProgress : phase === "upcoming" ? board.upcoming : board.earlier
  const existing = list.find((g) => g.key === key)
  const next = existing
    ? list.map((g) => (g.key === key ? { ...g, shifts: [...g.shifts, shift].sort(dayOfShiftOrder) } : g))
    : [...list, { key, date: shift.date, startTime: shift.startTime, shifts: [shift] }]
  next.sort((a, b) => a.key.localeCompare(b.key))
  const updated = phase === "in_progress" ? { ...board, inProgress: next } : phase === "upcoming" ? { ...board, upcoming: next } : { ...board, earlier: next }
  return { board: updated, phase }
}

export const personName = (p: Pick<DayOfPerson, "firstName" | "lastName">) => `${p.firstName} ${p.lastName}`.trim()

/** « Bar, Soir » or « Bar »: a comma, never the « · » read aloud as « point ». */
export function shiftName(s: Pick<DayOfShift, "roleName" | "label">): string {
  return s.label && s.label !== s.roleName ? `${s.roleName}, ${s.label}` : s.roleName
}

/**
 * Search (#377 folding): a shift whose role or label matches keeps everyone; otherwise only the
 * people whose name matches, and shifts left without anyone are dropped. Groups left empty too.
 */
export function filterGroups(groups: DayOfGroup[], query: string): DayOfGroup[] {
  const q = fold(query.trim())
  if (!q) return groups
  return groups
    .map((g) => ({
      ...g,
      shifts: g.shifts
        .map((s) => (fold(`${s.roleName} ${s.label}`).includes(q) ? s : { ...s, people: s.people.filter((p) => fold(personName(p)).includes(q)) }))
        .filter((s) => s.people.length > 0 || fold(`${s.roleName} ${s.label}`).includes(q)),
    }))
    .filter((g) => g.shifts.length > 0)
}

export type ShiftCounts = { expected: number; present: number; absent: number; leftEarly: number; missing: number }

/**
 * Expected (confirmed) people, those marked present, those marked absent, those who left before
 * the end, and the places nobody has taken. A person who left is not among the present ones here:
 * the count line says what the shift holds now. `stateOf` lets the board apply the marks made on
 * this phone over the server's board.
 */
export function shiftCounts(shift: Pick<DayOfShift, "capacity" | "people">, stateOf: (p: DayOfPerson) => AttendanceState): ShiftCounts {
  const expected = shift.people.length
  let present = 0
  let absent = 0
  let leftEarly = 0
  for (const p of shift.people) {
    const state = stateOf(p)
    if (state === "present") present += 1
    else if (state === "absent") absent += 1
    else if (state === "left_early") leftEarly += 1
  }
  return { expected, present, absent, leftEarly, missing: Math.max(0, shift.capacity - expected) }
}

const s = (n: number) => (n > 1 ? "s" : "")

/** « 2 présents sur 4 attendus, 1 absent, 1 parti avant la fin » for a shift card. */
export function presenceLine(c: ShiftCounts): string {
  if (c.expected === 0) return "Personne d'inscrit"
  const line = `${c.present} présent${s(c.present)} sur ${c.expected} attendu${s(c.expected)}`
  const withAbsent = c.absent > 0 ? `${line}, ${c.absent} absent${s(c.absent)}` : line
  return c.leftEarly > 0 ? `${withAbsent}, ${c.leftEarly} parti${s(c.leftEarly)} avant la fin` : withAbsent
}

/** « Il manque 1 personne. », or null when every place is taken. */
export function missingLine(c: ShiftCounts): string | null {
  return c.missing > 0 ? `Il manque ${c.missing} personne${s(c.missing)}.` : null
}

/** « de 22h à 2h le lendemain » for a shift card. */
export function shiftHours(sh: Pick<DayOfShift, "startTime" | "endTime">): string {
  return `de ${fmtHour(sh.startTime)} à ${fmtHour(sh.endTime)}${crossesMidnight(sh.startTime, sh.endTime) ? " le lendemain" : ""}`
}

/**
 * Heading of a group of shifts starting together: « Depuis 14h » for running ones, « À 16h » for
 * the coming ones, « 8h » for the ones over. A start on another day than today is named (« hier »,
 * « demain »), so a night shift that started yesterday reads « Depuis hier 22h ».
 */
export function groupHeading(g: Pick<DayOfGroup, "date" | "startTime">, phase: Exclude<DayOfPhase, "later">, today: string): string {
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const day = g.date === today ? "" : g.date === yesterday ? "hier " : g.date === tomorrow ? "demain " : ""
  const hour = fmtHour(g.startTime)
  if (phase === "in_progress") return `Depuis ${day}${hour}`
  if (phase === "upcoming") return day ? `Demain à ${hour}` : `À ${hour}`
  return `Commencé ${day}à ${hour}`
}

/** What the live region says after a toggle: the person, the new state, and where the shift stands. */
export function presenceAnnouncement(name: string, present: boolean, shift: string, c: ShiftCounts): string {
  return attendanceAnnouncement(name, present ? "check_in" : "undo_check_in", shift, c)
}

const ANNOUNCED: Record<AttendanceTransition, string> = {
  check_in: "Présence enregistrée",
  undo_check_in: "Présence annulée",
  mark_absent: "Absence enregistrée",
  undo_absent: "Absence annulée",
  mark_left_early: "Départ enregistré",
  undo_left_early: "Départ annulé",
}

/**
 * « Absence enregistrée pour Léa Morel. Bar : 2 présents sur 4 attendus, 1 absent. » (#1141).
 * The departure undone says that the person is present again, not merely expected.
 */
export function attendanceAnnouncement(name: string, transition: AttendanceTransition, shift: string, c: ShiftCounts): string {
  if (transition === "undo_left_early") return `Départ annulé pour ${name} : présence rétablie. ${shift} : ${presenceLine(c)}.`
  return `${ANNOUNCED[transition]} pour ${name}. ${shift} : ${presenceLine(c)}.`
}

/**
 * Said once, and shown in the row, when an action changed nothing because another device recorded
 * a state meanwhile (#1141): the row takes the server's state, nothing is retried. Null when the
 * server says « attendu » (nothing recorded elsewhere to name): the caller keeps its plain message.
 */
const CONFLICT: Record<Exclude<AttendanceState, "expected">, string> = {
  present: "Une présence est déjà enregistrée",
  absent: "Une absence est déjà enregistrée",
  left_early: "Un départ est déjà enregistré",
}

/** The sentence of the state another device recorded first, per state (#1141). */
export function conflictAnnouncement(name: string, state: AttendanceState, shift: string, c: ShiftCounts): string | null {
  if (state === "expected") return null
  return `${CONFLICT[state]} pour ${name}, depuis un autre appareil. ${shift} : ${presenceLine(c)}.`
}

/** What the bulk route says about one requested registration after an attendance action (#1141). */
export type AttendanceAnswer =
  | { id: string; changed: boolean; state: AttendanceState; checkedInAt: string | null; moved?: boolean; gone?: boolean }
  | { id: string; changed: false; state: null; checkedInAt: null; moved?: boolean; gone: true }

const ANSWER_STATES: readonly unknown[] = ["expected", "present", "absent", "left_early"]

/** The answer about `registrationId` in the route's `results`, or null (previous release, odd shape). */
export function answerFor(results: unknown, registrationId: string): AttendanceAnswer | null {
  if (!Array.isArray(results)) return null
  for (const r of results as Record<string, unknown>[]) {
    if (typeof r !== "object" || r === null || r.id !== registrationId || typeof r.changed !== "boolean") continue
    if (r.gone === true && r.changed === false) return { id: registrationId, changed: false, state: null, checkedInAt: null, gone: true }
    if (!ANSWER_STATES.includes(r.state)) continue
    return { id: registrationId, changed: r.changed, state: r.state as AttendanceState, checkedInAt: typeof r.checkedInAt === "string" ? r.checkedInAt : null, moved: r.moved === true }
  }
  return null
}

/** The registration is no longer on the shift the press was meant for: swapped away, or deleted. */
export const leftShift = (a: AttendanceAnswer | null): boolean => !!a && (a.moved === true || a.gone === true)

/** « Zoé Müller ne figure plus parmi les personnes attendues, Bar, Soir. » */
export function leftShiftSentence(name: string, shift: string): string {
  return `${name} ne figure plus parmi les personnes attendues, ${shift}.`
}

/**
 * What is said once, and shown in the row, when an action changed nothing (#1141). The person
 * left this shift (`moved`, `gone`): the sentence of a person leaving the board. Another device
 * recorded a presence or an absence first: that sentence. Otherwise (back to « attendu »
 * elsewhere, no longer confirmed, or an answer without details): « Rien n'a changé ».
 */
export function unchangedAnnouncement(name: string, answer: AttendanceAnswer | null, shift: string, c: ShiftCounts): string {
  if (leftShift(answer)) return leftShiftSentence(name, shift)
  return (answer?.state ? conflictAnnouncement(name, answer.state, shift, c) : null) ?? `Rien n'a changé pour ${name} : la liste est mise à jour.`
}

/** The state the board's own data gives a person, before the marks made on this phone. */
export const personState = (p: Pick<DayOfPerson, "checkedInAt" | "attendanceStatus">): AttendanceState => attendanceStateOf(p)

/** What a press on the row's first button does from `state`, and its label. */
export const PRIMARY_ACTION: Record<AttendanceState, { transition: AttendanceTransition; label: string }> = {
  expected: { transition: "check_in", label: "Marquer présent" },
  present: { transition: "undo_check_in", label: "Annuler la présence" },
  absent: { transition: "undo_absent", label: "Annuler l'absence" },
  left_early: { transition: "undo_left_early", label: "Annuler le départ" },
}

/** Said once typing has paused: how many shifts and people the search leaves. */
export function searchAnnouncement(groups: DayOfGroup[]): string {
  const shifts = groups.reduce((n, g) => n + g.shifts.length, 0)
  const people = groups.reduce((n, g) => n + g.shifts.reduce((m, sh) => m + sh.people.length, 0), 0)
  if (shifts === 0) return "Aucun résultat."
  return `${shifts} créneau${shifts > 1 ? "x" : ""}, ${people} personne${s(people)} affichée${s(people)}.`
}

/** A `tel:` link from a phone as typed: digits and a leading « + » only. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`
}

/** The board route the open page polls (#1141), with the page's « Secteur » filter (#1170) when one is chosen. */
export function dayOfBoardUrl(eventId: string, sector = ""): string {
  const base = `/api/admin/events/${encodeURIComponent(eventId)}/day-of`
  return sector ? `${base}?${new URLSearchParams({ [SECTOR_FILTER_PARAM]: sector })}` : base
}

/**
 * The attendance request of this page: the very route and actions of the registrations list
 * (#399, #1141), for one registration, so the same rules (active registrations only, a write
 * conditional on the starting state and on the shift) and the same event log entries apply.
 */
export function attendanceRequest(eventId: string, registrationId: string, transition: AttendanceTransition, observedShiftId?: string): { url: string; body: { action: AttendanceTransition; registrationIds: string[]; observedShifts?: Record<string, string> } } {
  return {
    url: `/api/admin/events/${encodeURIComponent(eventId)}/registrations/bulk`,
    // The shift the row was shown on: the server writes nothing if the person has moved since.
    body: { action: transition, registrationIds: [registrationId], ...(observedShiftId ? { observedShifts: { [registrationId]: observedShiftId } } : {}) },
  }
}

/** The check-in form of `attendanceRequest` (#399). */
export function presenceRequest(eventId: string, registrationId: string, present: boolean): { url: string; body: { action: "check_in" | "undo_check_in"; registrationIds: string[] } } {
  const action = present ? "check_in" : "undo_check_in"
  return { url: attendanceRequest(eventId, registrationId, action).url, body: { action, registrationIds: [registrationId] } }
}
