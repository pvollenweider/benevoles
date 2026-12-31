// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { absentOn } from "@/lib/volunteer-absence-db"
import { prisma } from "./prisma"
import { acceptsRegistrations } from "./registration-window"
import { orgBaseUrl } from "./urls"
import { logEvent, SYSTEM_ACTOR } from "./event-log"
import { OCCUPYING_STATUSES, canOfferSpot, lockShifts } from "./registration-capacity"
import { registrationToken } from "./token-vault"
import { orgTimeZone } from "./time-zone"
import { deliverAfterResponse, enqueueNotifications } from "./notifications/outbox"
import { shiftStartsAt } from "./cancel-deadline"
import { waitlistOfferExpiry } from "./waitlist-offer"
import { committedDuty, judgeDutyChange, readWorkloadGate, readWorkloadPerson } from "./workload-guard"
import { answerValuesMatch, reservedAnswerConditions } from "./role-answer"
import { formatCalendarDay } from "./utils"

/** Waiting people looked at for one freed spot, at most (a shift's waitlist is small). */
const PROMOTION_CANDIDATES = 50

/**
 * When a spot opens on a shift, offer it to the first person on the waitlist.
 * Called after a registration is cancelled or an offered spot expires.
 *
 * `causedByLogId` links this offer back to the EventLog entry for whatever freed the spot
 * (a cancellation, most often) so narrative mode can tell "X cancelled, which let Y move up
 * the waitlist" as one causal chain instead of two coincidentally-timed entries.
 */
export async function promoteNextInWaitlist(shiftId: string, causedByLogId?: string, now: Date = new Date()): Promise<boolean> {

  // Under a lock on the shift (#264): two cancellations freeing two spots at once must offer
  // them to two different people, and a spot is only offered if one is actually free — callers
  // don't have to know whether their cancellation really freed one (already-cancelled row,
  // over-capacity shift, spot already re-taken).
  const offered = await prisma.$transaction(async (tx) => {
    await lockShifts(tx, [shiftId])
    const shift = await tx.shift.findUnique({
      where: { id: shiftId },
      select: { id: true, eventId: true, roleName: true, reservedQuestionId: true, reservedAnswers: true, capacity: true, status: true, date: true, startTime: true, endTime: true, mealOnTheGo: true, placeId: true, event: { select: { publicStatus: true, registrationsOpen: true, registrationOpensAt: true, registrationClosesAt: true, organization: { select: { timeZone: true } } } } },
    })
    if (!shift) return null
    // The answer window never runs past the shift's start, and a shift starting within the hour
    // is not offered at all (#946): see waitlistOfferExpiry.
    const expiresAt = waitlistOfferExpiry(now, shiftStartsAt(shift, orgTimeZone(shift.event?.organization)))
    if (!expiresAt) return null
    // Registrations closed (#463): a freed spot is not offered; offers already made stay valid.
    if (shift.event && !acceptsRegistrations(shift.event)) return null
    const occupied = await tx.registration.count({ where: { shiftId, status: { in: [...OCCUPYING_STATUSES] } } })
    if (!canOfferSpot({ capacity: shift.capacity, occupied, shiftStatus: shift.status })) return null

    // First waiting registration for this shift (oldest = lowest position). Under workload protection
    // (#1171), someone whose acceptance would break a limit is passed over and stays waiting: the
    // spot goes to the next person instead of being held by an offer that cannot be taken. Best
    // effort, without their locks (an offer is no commitment): the acceptance checks again.
    const gate = await readWorkloadGate(tx, shift.eventId)
    // A policy that does not parse accepts nothing: no offer either, until the organisation fixes it.
    if (gate.kind === "incomplete") return null
    // Answer condition (#962): someone whose stored answer does not open the poste stays waiting,
    // like someone the workload protection cannot take; the spot goes to the next person.
    const condition = reservedAnswerConditions((await tx.shift.findMany({
      where: { eventId: shift.eventId, roleName: shift.roleName, status: { not: "cancelled" } },
      select: { roleName: true, reservedQuestionId: true, reservedAnswers: true },
    })) ?? []).get(shift.roleName)
    let candidate: { id: string } | null = null
    // Someone absent that day (#1923) stays waiting, keeps their rank for other days, and the
    // spot goes to the next person: nobody decides here, so the absence is never overridden.
    const anyAbsent = await tx.volunteerAbsence.count({
      where: { fromDay: { lte: shift.date }, untilDay: { gte: shift.date }, volunteer: { registrations: { some: { shiftId, status: "waiting" } } } },
    })
    if (!condition && gate.kind === "off" && anyAbsent === 0) {
      // No condition and no workload protection: the first waiting person, one read, as before.
      candidate = await tx.registration.findFirst({
        where: { shiftId, status: "waiting" },
        orderBy: { waitingPosition: "asc" },
        select: { id: true },
      })
    } else {
      const waiting = (await tx.registration.findMany({
        where: { shiftId, status: "waiting" },
        orderBy: { waitingPosition: "asc" },
        select: { id: true, volunteerId: true },
        take: PROMOTION_CANDIDATES,
      })) ?? []
      const conditionAnswers = condition
        ? new Map((await tx.questionAnswer.findMany({
            where: { eventId: shift.eventId, questionId: condition.questionId, volunteerId: { in: waiting.map((w) => w.volunteerId) } },
            select: { volunteerId: true, values: true },
          })).map((a) => [a.volunteerId, a.values]))
        : new Map<string, string[]>()
      const absent = anyAbsent > 0 ? await absentOn(tx, waiting.map((w) => w.volunteerId), shift.date) : new Map()
      for (const w of waiting) {
        if (absent.has(w.volunteerId)) continue
        if (condition && !answerValuesMatch(condition, conditionAnswers.get(w.volunteerId))) continue
        if (gate.kind === "off") { candidate = w; break }
        const before = await committedDuty(tx, shift.eventId, w.volunteerId)
        // Their birth date and own limits too (#1171, lot 2): a skip, never a lock (Codex, PR 1).
        if (judgeDutyChange(gate, before, { add: [shift] }, await readWorkloadPerson(tx, shift.eventId, w.volunteerId)).ok) {
          candidate = w
          break
        }
      }
    }
    if (!candidate) return null

    await tx.registration.update({
      where: { id: candidate.id },
      data: {
        status: "offered",
        waitingOfferedAt: now,
        waitingExpiresAt: expiresAt,
      },
    })

    const next = await tx.registration.findUniqueOrThrow({
      where: { id: candidate.id },
      include: {
        volunteer: true,
        shift: true,
        event: { include: { organization: { select: { slug: true, name: true, timeZone: true } } } },
      },
    })
    const orgSlug = next.event.organization.slug
    const confirmUrl = `${orgBaseUrl(orgSlug)}/waitlist/${registrationToken.reveal(next)}/confirm`
    const expiresAtLabel = dateText(expiresAt, "fr", {
      weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: orgTimeZone(next.event.organization),
    })

    // Stored in the same transaction as the offer (#352): an offer is never left without its
    // email, which is the only way the volunteer learns about it before it expires. Delivered
    // after commit, retried by the cron if SMTP fails (#311).
    const outboxIds = await enqueueNotifications([{
      kind: "waitlist_offered",
      organizationId: next.event.organizationId,
      volunteerId: next.volunteerId,
      dedupeKey: `waitlist_offered:${next.id}:${expiresAt.toISOString()}`,
      recipient: { email: next.volunteer.email, name: next.volunteer.firstName },
      data: {
        volunteerName: next.volunteer.firstName,
        eventTitle: next.event.title,
        shiftLabel: next.shift.label,
        shiftDate: formatCalendarDay(next.shift.date),
        shiftStart: next.shift.startTime,
        shiftEnd: next.shift.endTime,
        confirmUrl,
        expiresAt: expiresAtLabel,
      },
    }], tx)
    return { next, outboxIds }
  })
  if (!offered) return false
  const { next, outboxIds } = offered

  await logEvent({
    eventId: next.eventId,
    actor: SYSTEM_ACTOR,
    action: "registration.waitlist_offered",
    entityType: "Registration",
    entityId: next.id,
    changes: { status: { from: "waiting", to: "offered" } },
    causedByLogId,
  })

  deliverAfterResponse(outboxIds)
  return true
}

/** Upper bound of offers made for one shift in one reconciliation run (a shift is small). */
export const RECONCILE_MAX_OFFERS_PER_SHIFT = 50

/**
 * Catches up on promotions that didn't happen (audit): a cancellation commits first, then the
 * promotion runs on its own; if that fails (a database blip), the freed spot would stay free while
 * people wait. Run by the hourly cron: for every upcoming shift with someone waiting, offer spots
 * until none is free. promoteNextInWaitlist locks the shift and checks the spot, so this is a no-op
 * when everything already went well, and safe next to a concurrent cancellation.
 */
export async function reconcileWaitlists(
  now: Date = new Date(),
  promote: (shiftId: string) => Promise<boolean> = (id) => promoteNextInWaitlist(id),
): Promise<{ shifts: number; offered: number }> {
  const today = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`)
  const rows = await prisma.registration.findMany({
    where: { status: "waiting", shift: { status: { not: "cancelled" }, date: { gte: today } } },
    select: { shiftId: true },
    distinct: ["shiftId"],
  })
  let offered = 0
  for (const { shiftId } of rows) {
    for (let i = 0; i < RECONCILE_MAX_OFFERS_PER_SHIFT; i++) {
      if (!(await promote(shiftId))) break
      offered++
    }
  }
  return { shifts: rows.length, offered }
}
