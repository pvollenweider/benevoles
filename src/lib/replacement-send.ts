// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Appeler les remplaçants » (#1927): who an organiser's call for one shift goes to. Only people who
 * ticked « Je peux dépanner », still have a place on the event, and could take this shift. Nobody is
 * picked one by one: the organiser sees who is written to, who is not, and why. Pure, shared by the
 * screen and the send, which counts again.
 */

import { findCandidates, type AbsenceRef, type EventShiftRef, type LiveRegistration, type OpenShift, type PoolMember } from "./open-shifts"
import { COMMITTED_STATUSES } from "./registration-capacity"
import type { ShiftDeclineRef } from "./shift-declines"

export const REPLACEMENT_SETTING_LABEL = "Appels aux remplaçants"
export const REPLACEMENT_SETTING_HINT = "Sur « Mes inscriptions », les bénévoles peuvent cocher « Je peux dépanner ». Quand une place se libère, vous leur écrivez depuis « Chercher des bénévoles » ; la première personne qui répond passe en premier."
export const REPLACEMENT_CALL_SUBJECT = "Peux-tu dépanner ?"

export type LeftOutReason = "no_place" | "inactive" | "no_email" | "already" | "reserved" | "age" | "absent" | "overlap" | "role_limit" | "workload" | "incomplete" | "declined"

export const LEFT_OUT_TEXTS: Record<LeftOutReason, string> = {
  no_place: "n'a plus d'inscription à cet événement",
  inactive: "membre inactif",
  no_email: "sans adresse email",
  already: "déjà inscrit sur ce créneau, ou en attente",
  reserved: "poste réservé à d'autres",
  age: "âge minimum non atteint, ou date de naissance non indiquée",
  absent: "absence ce jour-là",
  overlap: "autre créneau au même moment",
  role_limit: "a déjà le nombre maximum de créneaux sur ce poste",
  workload: "dépasserait les limites de charge de l'événement",
  incomplete: "il manque son téléphone ou une réponse demandée pour ce poste",
  declined: "a répondu « Je ne peux pas » pour ce créneau",
}

export type ReplacementAudience = {
  recipients: PoolMember[]
  leftOut: { member: PoolMember; reason: LeftOutReason }[]
}

export function replacementAudience(input: {
  shift: OpenShift
  /** Volunteers who agreed to be called for this event. */
  pool: readonly string[]
  eventShifts: EventShiftRef[]
  members: PoolMember[]
  registrations: LiveRegistration[]
  declines: ShiftDeclineRef[]
  absences: AbsenceRef[]
  eventOverlapsAllowed?: boolean
  /** What only the server can judge (limits, workload, missing answers), asked last. */
  obstacle?: (member: PoolMember) => LeftOutReason | null
}): ReplacementAudience {
  const { shift, eventShifts, registrations, declines, absences, eventOverlapsAllowed } = input
  const pool = new Set(input.pool)
  // A place not confirmed by email yet is no presence on the event, as when the person answers.
  const present = new Set(registrations.filter((r) => r.status !== "unconfirmed").map((r) => r.volunteerId))
  // Waiting for another shift, or offered it, does not clash: only a commitment does.
  const committed: readonly string[] = COMMITTED_STATUSES
  const counted = registrations.filter((r) => r.shiftId === shift.id || committed.includes(r.status))
  const declined = new Set(declines.filter((d) => d.shiftId === shift.id).map((d) => d.volunteerId))
  const reasonOf = (member: PoolMember): LeftOutReason | null => {
    if (!present.has(member.id)) return "no_place"
    // The same rules as « Chercher des bénévoles », one person at a time so each has their reason.
    const { candidates, excluded } = findCandidates({ shifts: [shift], eventShifts, members: [member], registrations: counted, invites: [], absences, eventOverlapsAllowed })
    if (excluded.inactive) return "inactive"
    if (excluded.noEmail) return "no_email"
    if (excluded.alreadyOnShifts) return "already"
    if (excluded.tooYoung || (shift.minAge && !member.birthDate)) return "age"
    if (excluded.reserved) return "reserved"
    const status = candidates[0]?.fits[0].status
    if (status === "absent" || status === "overlap") return status
    if (declined.has(member.id)) return "declined"
    return input.obstacle?.(member) ?? null
  }
  const out: ReplacementAudience = { recipients: [], leftOut: [] }
  const byName = (a: PoolMember, b: PoolMember) => a.lastName.localeCompare(b.lastName, "fr") || a.firstName.localeCompare(b.firstName, "fr")
  for (const member of input.members.filter((m) => pool.has(m.id)).sort(byName)) {
    const reason = reasonOf(member)
    if (reason) out.leftOut.push({ member, reason })
    else out.recipients.push(member)
  }
  return out
}

/** Someone waits for this very shift: the place is theirs first, no call goes out. */
export function hasWaitlist(registrations: LiveRegistration[], shiftId: string): boolean {
  return registrations.some((r) => r.shiftId === shiftId && r.status === "waiting")
}

/** One shift a call can go out for, as the organiser's screen shows it. */
export type ReplacementShiftView = {
  id: string
  label: string
  day: string
  shortDay: string
  hours: string
  placesLeft: number
  requiresApproval: boolean
  waitlist: boolean
  /** When its last call was sent (ISO). */
  lastCall: string | null
  recipients: { id: string; name: string }[]
  leftOut: { id: string; name: string; reason: LeftOutReason }[]
}
