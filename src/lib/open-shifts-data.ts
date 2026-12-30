// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { volunteeringOnly } from "./event-kind"
import type { OrgScopedPrisma } from "./prisma-org"
import { LIVE_STATUSES } from "./registration-capacity"
import { reservedRoles } from "./role-reservation"
import { reservedAnswerConditions } from "./role-answer"
import { assignedOnlyRoles } from "./role-assignment"
import { spokenStaffingState, staffingStateText, staffingSummary } from "./staffing"
import { openHorizonDay } from "./registration-window"
import { orgTimeZone } from "./time-zone"
import { absenceDayDate, absenceDayKey, todayInZone } from "./volunteer-absence"
import type { AbsenceRef, EventShiftRef, InviteRef, LiveRegistration, OpenShift, PoolMember } from "./open-shifts"

/**
 * What « Chercher des bénévoles » (#566) reads, for the page and the send alike: the event, its
 * underfilled shifts (« Où manque-t-il du monde ? », #394), the organization's members, their live
 * registrations and invitations on this event. Everything through the organization-scoped client.
 */
export async function loadOpenShiftsContext(db: OrgScopedPrisma, eventId: string) {
  const stored = await db.event.findFirst({
    where: { id: eventId },
    select: {
      id: true, title: true, slug: true, organizationId: true,
      kind: true, publicStatus: true, registrationsOpen: true, registrationOpensAt: true, registrationClosesAt: true, overlapsAllowed: true, openWeeksAhead: true, replacementCallsEnabled: true, location: true,
      organization: { select: { name: true, slug: true, timeZone: true } },
      shifts: {
        where: { status: { not: "cancelled" } },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        select: {
          id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true, minVolunteers: true, status: true, reservedTags: true, reservedQuestionId: true, reservedAnswers: true, minAge: true, requiresApproval: true, overlapAllowed: true, assignedOnly: true,
          registrations: { where: { status: { in: [...LIVE_STATUSES] } }, select: { volunteerId: true, status: true } },
        },
      },
    },
  })
  if (!stored) return null
  const event = { ...stored, replacementCallsEnabled: volunteeringOnly(stored, stored.replacementCallsEnabled) }

  const [volunteers, invites, declines, answers, absences, pool, calls] = await Promise.all([
    // Merged records (#600) are tombstones, not members.
    db.volunteer.findMany({
      where: { mergedIntoId: null },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: { id: true, firstName: true, lastName: true, email: true, active: true, tags: true, availabilityPeriods: true, availabilityNote: true, birthDate: true },
    }),
    db.memberInvite.findMany({ where: { eventId }, select: { volunteerId: true, declinedAt: true } }),
    // « Je ne peux pas » for one precise shift (#1303), on this event's shifts only.
    db.shiftDecline.findMany({
      where: { shift: { eventId } },
      select: { volunteerId: true, shiftId: true, declinedAt: true },
    }),
    // Stored answers (#962) of the members, only when a poste is reserved to one of them.
    event.shifts.some((s) => s.reservedQuestionId)
      ? db.questionAnswer.findMany({ where: { eventId }, select: { volunteerId: true, questionId: true, values: true } })
      : Promise.resolve([]),
    // Long absences not over yet (#1923): shown next to the member, who stays listed.
    db.volunteerAbsence.findMany({
      where: { untilDay: { gte: absenceDayDate(todayInZone(new Date(), orgTimeZone(event.organization))) } },
      select: { volunteerId: true, fromDay: true, untilDay: true },
    }),
    // « Je peux dépanner » (#1927), and the calls already sent, only where the event offers them.
    event.replacementCallsEnabled ? db.replacementPoolMember.findMany({ where: { eventId }, select: { volunteerId: true } }) : Promise.resolve([]),
    event.replacementCallsEnabled ? db.replacementCallLink.groupBy({ by: ["shiftId"], where: { eventId }, _max: { createdAt: true } }) : Promise.resolve([]),
  ])

  const eventShifts: EventShiftRef[] = event.shifts.map((s) => ({
    id: s.id, roleName: s.roleName, label: s.label, date: s.date.toISOString().slice(0, 10), startTime: s.startTime, endTime: s.endTime, overlapAllowed: s.overlapAllowed,
  }))
  const summary = staffingSummary(
    event.shifts.map((s) => ({
      id: s.id, roleName: s.roleName, label: s.label, date: s.date.toISOString().slice(0, 10),
      startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, minVolunteers: s.minVolunteers, closed: s.status === "closed",
      active: s.registrations.filter((r) => r.status === "active").length,
      waiting: s.registrations.filter((r) => r.status === "waiting" || r.status === "offered").length,
      requested: s.registrations.filter((r) => r.status === "requested").length,
    })),
    [],
  )
  const minAgeOf = new Map(event.shifts.map((s) => [s.id, s.minAge]))
  const approvalOf = new Map(event.shifts.map((s) => [s.id, s.requiresApproval]))
  const overlapAllowedOf = new Map(event.shifts.map((s) => [s.id, s.overlapAllowed]))
  // Reserved roles (#470): one set of tags per role, whichever shift carries it.
  const reserved = reservedRoles(event.shifts)
  const answerConditions = reservedAnswerConditions(event.shifts)
  // Roles assigned by the organisation only (#1145): never proposed to members, who could not take
  // them; counted, so the page says where they went.
  const assignedOnly = assignedOnlyRoles(event.shifts)
  const assignedOnlyLeftOut = summary.underfilled.filter((s) => assignedOnly.has(s.roleName)).length
  // The rolling window (#1922): a shift not open yet is not proposed, nobody could take it.
  const horizon = openHorizonDay(new Date(), event.openWeeksAhead, orgTimeZone(event.organization))
  const beyondWindow = (s: { date: string }) => horizon !== null && s.date > horizon
  const beyondWindowLeftOut = summary.underfilled.filter((s) => !assignedOnly.has(s.roleName) && beyondWindow(s)).length
  // Underfilled shifts in time order: the order the email and the picker read best in. A replacement
  // call (#1927) may name one beyond the window: whoever answers is not held by it.
  const replacementShifts: OpenShift[] = summary.underfilled
    .filter((s) => !assignedOnly.has(s.roleName))
    .map((s) => ({ id: s.id, roleName: s.roleName, label: s.label, date: s.date, startTime: s.startTime, endTime: s.endTime, placesLeft: s.missing, reservedTags: reserved.get(s.roleName) ?? [], answerCondition: answerConditions.get(s.roleName) ?? null, minAge: minAgeOf.get(s.id) ?? null, requiresApproval: approvalOf.get(s.id) ?? false, overlapAllowed: overlapAllowedOf.get(s.id) ?? false,
      // The state against the minimum (#949), for the organizer's list only: never in the email.
      staffingState: staffingStateText(s, s.state ?? "open"), spokenStaffingState: spokenStaffingState(s, s.state ?? "open") }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.roleName.localeCompare(b.roleName, "fr"))

  const openShifts = replacementShifts.filter((s) => !beyondWindow({ date: String(s.date) }))

  const answersOf = new Map<string, Record<string, string[]>>()
  for (const a of answers) answersOf.set(a.volunteerId, { ...(answersOf.get(a.volunteerId) ?? {}), [a.questionId]: a.values })
  const members: PoolMember[] = volunteers.map((v) => ({
    id: v.id, firstName: v.firstName, lastName: v.lastName, hasEmail: !!v.email?.trim(), active: v.active, tags: v.tags,
    availabilityPeriods: v.availabilityPeriods, availabilityNote: v.availabilityNote,
    birthDate: v.birthDate ? v.birthDate.toISOString().slice(0, 10) : null,
    answers: answersOf.get(v.id) ?? {},
  }))
  const registrations: LiveRegistration[] = event.shifts.flatMap((s) => s.registrations.map((r) => ({ volunteerId: r.volunteerId, shiftId: s.id, status: r.status })))
  const inviteRefs: InviteRef[] = invites.map((i) => ({ volunteerId: i.volunteerId, declined: !!i.declinedAt }))
  const declineRefs = declines.map((d) => ({ volunteerId: d.volunteerId, shiftId: d.shiftId, declinedAt: d.declinedAt }))
  const absenceRefs: AbsenceRef[] = absences.map((a) => ({ volunteerId: a.volunteerId, fromDay: absenceDayKey(a.fromDay), untilDay: absenceDayKey(a.untilDay) }))
  const tags = [...new Set(volunteers.flatMap((v) => v.tags))].sort((a, b) => a.localeCompare(b, "fr"))

  return { event, eventShifts, openShifts, replacementShifts, assignedOnlyLeftOut, beyondWindow: beyondWindowLeftOut > 0 ? { count: beyondWindowLeftOut, weeks: event.openWeeksAhead!, horizon: horizon! } : null, members, registrations, invites: inviteRefs, declines: declineRefs, absences: absenceRefs, tags, replacementPool: pool.map((p) => p.volunteerId), lastCalls: Object.fromEntries(calls.map((c) => [c.shiftId, c._max.createdAt!.toISOString()])), emails: new Map(volunteers.map((v) => [v.id, v.email])) }
}
