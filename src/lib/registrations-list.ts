// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { clockText } from "@/i18n/clock"
import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { fold } from "./text-fold"

import { shiftsClash } from "./shift-overlap"
import { shiftsOverlap } from "./utils"
import { clockTime } from "./gantt-utils"
import { matchesGroupFilter, type RegistrationGroupFilter } from "./group-links"

/**
 * Pure logic of the admin registrations list (RegistrationsManager, #291): filtering and conflicts.
 * Its sentences are in registration-sentences.ts and manual-add-text.ts.
 */

export type ShiftRef = {
  id: string; roleName: string; label: string; date: string
  startTime: string; endTime: string; capacity: number; registrationCount: number
  /** Its role may overlap another shift (#986): no overlap warning. */
  overlapAllowed?: boolean
  /** « Repas sur le pouce possible » (#1171, lot 2), read by the workload check. */
  mealOnTheGo?: boolean
  /** Place of the mission and its name (#1171, lot 2), read by the travel check. */
  placeId?: string | null
  placeName?: string | null
}

type ListRegistration = {
  status?: string
  groupLinkId?: string | null
  shift: ShiftRef
  volunteer: { id: string; firstName: string; lastName: string; email: string | null; birthDate?: string | Date | null }
}

/** Short date, e.g. "sam. 1er juin". */
export function fmtShortDate(iso: string): string {
  return dateText(new Date(iso + "T00:00:00Z"), currentLocale(), { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
}

/** "10:00" → "10h", "10:30" → "10h30"; legacy "25:30" → "1h30" (modulo 24). */
export function fmtHour(t: string): string {
  const [h, m] = clockTime(t).split(":")
  return clockText(Number(h), Number(m))
}

/** Rows matching the search text (name or email), role filter and shift filter. */
export function filterRegistrations<R extends ListRegistration>(
  registrations: R[],
  filters: { search: string; role: string; shiftId: string; requestsOnly?: boolean; groupLink?: RegistrationGroupFilter },
): R[] {
  const q = fold(filters.search)
  return registrations.filter((r) => {
    // Accents and case aside (#390): « zoe » finds Zoé.
    const matchSearch = !q || fold(`${r.volunteer.firstName} ${r.volunteer.lastName} ${r.volunteer.email ?? ""}`).includes(q)
    const matchRole = !filters.role || r.shift.roleName === filters.role
    const matchShift = !filters.shiftId || r.shift.id === filters.shiftId
    // « Demandes à traiter » (#484): only requests waiting for a decision.
    const matchStatus = !filters.requestsOnly || r.status === "requested"
    // « Par lien de groupe » (#947): one link, or the sign-ups that came through none.
    const matchGroup = matchesGroupFilter(r.groupLinkId, filters.groupLink ?? "")
    return matchSearch && matchRole && matchShift && matchStatus && matchGroup
  })
}

/** Shifts already held by the volunteer with this email (add form), or undefined if none. */
export function shiftsOfEmail(registrations: ListRegistration[], email: string): ShiftRef[] | undefined {
  return shiftsOfAddFormPerson(registrations, { volunteerId: "", email })
}

/** Who the add form is about (#914): the member chosen from the list, else the typed email. */
export type AddFormPerson = { volunteerId: string; email: string }

/** Whether a registration's volunteer is the add form's person. A chosen member is matched by id,
 * so a member without email is recognized too. */
export function isAddFormPerson(volunteer: { id: string; email: string | null }, person: AddFormPerson): boolean {
  if (person.volunteerId) return volunteer.id === person.volunteerId
  const normalized = person.email.trim().toLowerCase()
  return normalized !== "" && volunteer.email?.toLowerCase() === normalized
}

/** Shifts already held by the add form's person, or undefined if none. */
export function shiftsOfAddFormPerson(registrations: ListRegistration[], person: AddFormPerson): ShiftRef[] | undefined {
  const found = registrations.filter((r) => isAddFormPerson(r.volunteer, person)).map((r) => r.shift)
  return found.length > 0 ? found : undefined
}

/** A member offered by the « Membre existant » search of the add form (#914). */
export type MemberChoice = { id: string; firstName: string; lastName: string; email: string | null; phone: string | null; active: boolean }

/** How many search results the add form lists; the rest asks for a narrower search. */
export const MEMBER_CHOICES_SHOWN = 8

/**
 * Shifts (not already held) that clash with one of `existing` (#986: not with a cumulable role).
 * The admin picker keeps this informational « conflit » mention, so callers may leave the event's
 * setting (#1467) out on purpose; the warning that blocks a choice is `addConflictMessage`'s (manual-add-text.ts).
 */
export function overlappingShiftIds(shifts: ShiftRef[], existing: ShiftRef[] | undefined, eventOverlapsAllowed = false): Set<string> {
  if (!existing) return new Set()
  const held = new Set(existing.map((s) => s.id))
  return new Set(shifts.filter((s) => !held.has(s.id) && existing.some((e) => shiftsClash(s, e, eventOverlapsAllowed))).map((s) => s.id))
}

/**
 * The registrations whose volunteer holds two shifts at the same hours (#986, #1467), mapped to the
 * other shift. Every such pair is marked, whatever let it through (a cumulable poste, an event
 * that allows overlaps, or a setting turned off since): the organiser has to check the planning
 * either way, and a mark that vanished with the setting would hide exactly what to check.
 */
export function allowedOverlapMarks(
  registrations: { id: string; status?: string; volunteer: { id: string }; shift: ShiftRef }[],
): Map<string, ShiftRef> {
  const out = new Map<string, ShiftRef>()
  const committed = registrations.filter((r) => r.status === "active" || r.status === "requested")
  const byVolunteer = new Map<string, typeof committed>()
  for (const r of committed) byVolunteer.set(r.volunteer.id, [...(byVolunteer.get(r.volunteer.id) ?? []), r])
  for (const rows of byVolunteer.values()) {
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        if (!shiftsOverlap(rows[i].shift, rows[j].shift)) continue
        if (!out.has(rows[i].id)) out.set(rows[i].id, rows[j].shift)
        if (!out.has(rows[j].id)) out.set(rows[j].id, rows[i].shift)
      }
    }
  }
  return out
}

/** Roles a volunteer is registered on, to offer when making them sector leader. */
export function leaderRoleOptions(registrations: ListRegistration[], volunteerId: string): string[] {
  return [...new Set(registrations.filter((r) => r.volunteer.id === volunteerId).map((r) => r.shift.roleName))]
}
