// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { frenchRefusal } from "@/lib/signup-refusal-answer"
import { frenchCancelDeadline } from "@/lib/cancel-deadline-answer"
import { cancelPolicySentence } from "@/lib/cancel-deadline-text"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { logEvent } from "@/lib/event-log"
import { registrationToken } from "@/lib/token-vault"
import { deliverAfterResponse, enqueueNotifications } from "@/lib/notifications/outbox"
import { pickShiftInfo } from "@/lib/shift-info"
import { COMMITTED_STATUSES, lockShifts } from "@/lib/registration-capacity"
import { findOverlap, overlapWithExisting } from "@/lib/signup-eligibility"
import { checkDutyChange, lockVolunteerRows, lockWorkloadShared, readWorkloadGate, WorkloadRefusalError } from "@/lib/workload-guard"
import { frenchWorkload, workloadRefusalBody } from "@/lib/workload-answer"
import { workloadRefusalOf } from "@/lib/workload-refusal"
import { clearShiftDeclines } from "@/lib/shift-decline-clear"
import { answerValuesMatch, reservedAnswerConditions } from "@/lib/role-answer"
import { formatNumericCalendarDay } from "@/lib/utils"

const page = frenchAnswers("waitlistOffer")

/**
 * Accepts a spot offered from the waitlist. POST only (#1044): the offer email's link opens a
 * read-only page (/waitlist/[token]/confirm) whose « Prendre la place » button sends this request,
 * so a mail scanner or a link preview that follows the link, or runs its scripts, accepts nothing.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const rl = await rateLimit(getClientIp(_req), "waitlist-confirm", 10, 60 * 60 * 1000)
  if (!rl.ok) return NextResponse.json({ error: page("errors.rate_limited"), code: "rate_limited" }, { status: 429 })

  const { token } = await params

  const reg = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: "offered" },
    include: {
      volunteer: true,
      shift: true,
      event: { include: { organization: { select: { name: true, slug: true, ...ORG_LIFECYCLE_SELECT } } } },
    },
  })

  if (!reg) {
    return offerGone()
  }
  if (!orgLinksOpen(reg.event.organization)) return orgUnavailableResponse()

  if (reg.waitingExpiresAt && reg.waitingExpiresAt < new Date()) {
    return NextResponse.json({ error: page("errors.offer_expired"), code: "offer_expired" }, { status: 410 })
  }

  // Answer condition (#962), on the volunteer's stored answer: an offer made before their answer
  // changed is never accepted against the poste's current condition.
  const condition = reservedAnswerConditions((await prisma.shift.findMany({
    where: { eventId: reg.eventId, roleName: reg.shift.roleName, status: { not: "cancelled" } },
    select: { roleName: true, reservedQuestionId: true, reservedAnswers: true },
  })) ?? []).get(reg.shift.roleName)
  if (condition) {
    const answer = await prisma.questionAnswer.findFirst({
      where: { eventId: reg.eventId, volunteerId: reg.volunteerId, questionId: condition.questionId },
      select: { values: true },
    })
    if (!answerValuesMatch(condition, answer?.values)) {
      const question = await prisma.eventQuestion.findFirst({ where: { id: condition.questionId, eventId: reg.eventId }, select: { label: true } })
      return NextResponse.json({ error: frenchRefusal({ code: "conditions", conditions: [{ question: question?.label ?? condition.questionId, answers: condition.answers }] }) }, { status: 403 })
    }
  }

  // Conditional on the offer still standing (#264): a double confirm (double click, link
  // prefetch + click) must not confirm twice, and an offer the cron just expired can't be taken.
  // The confirmation email is stored in the same transaction (#352).
  // On a « Sur validation » shift (#484) the offered spot becomes a request: the spot stays held,
  // the organizer still decides.
  let next: "requested" | "active" = reg.shift.requiresApproval ? "requested" : "active"
  let outboxIds: string[] | null
  try {
    outboxIds = await prisma.$transaction(async (tx) => {
      // Workload protection (#1171): taking the place creates a commitment. Locks in the global order
      // (workload, shift, volunteer); the shift's hours and approval mode are read again under them.
      await lockWorkloadShared(tx, reg.eventId)
      const gate = await readWorkloadGate(tx, reg.eventId)
      await lockShifts(tx, [reg.shiftId])
      await lockVolunteerRows(tx, [reg.volunteerId])
      const shift = await tx.shift.findFirst({ where: { id: reg.shiftId }, select: { id: true, label: true, date: true, startTime: true, endTime: true, mealOnTheGo: true, placeId: true, requiresApproval: true, overlapAllowed: true } })
      if (!shift) return null
      next = shift.requiresApproval ? "requested" : "active"
      // Overlap (#1783), like a sign-up: the place taken must not clash with a mission the person
      // already holds on this event, read under the same volunteer lock as the sign-up's check.
      const held = await tx.registration.findMany({
        where: { volunteerId: reg.volunteerId, eventId: reg.eventId, id: { not: reg.id }, status: { in: [...COMMITTED_STATUSES] }, shift: { status: { not: "cancelled" } } },
        include: { shift: true },
      })
      const clash = findOverlap(held, [shift], new Set(), reg.event.overlapsAllowed)
      if (clash) throw new WaitlistOverlapError(clash.label)
      if (gate.kind !== "off") {
        const verdict = await checkDutyChange(tx, gate, reg.eventId, reg.volunteerId, { add: [shift] })
        if (!verdict.ok) throw new WorkloadRefusalError(verdict, reg.volunteerId)
      }
      const { count } = await tx.registration.updateMany({
        where: {
          id: reg.id,
          status: "offered",
          OR: [{ waitingExpiresAt: null }, { waitingExpiresAt: { gte: new Date() } }],
        },
        data: {
          status: next,
          waitingPosition: null,
          waitingOfferedAt: null,
          waitingExpiresAt: null,
        },
      })
      if (count === 0) return null
      // Accepting the offered place takes the shift: a « Je ne peux pas » answer for it goes (#1303).
      await clearShiftDeclines(tx, reg.volunteerId, [reg.shiftId])
      const shiftWords = {
        label: reg.shift.label,
        roleName: reg.shift.roleName,
        date: formatNumericCalendarDay(reg.shift.date),
        startTime: reg.shift.startTime,
        endTime: reg.shift.endTime,
      }
      if (next === "requested") {
        return enqueueNotifications([{
          kind: "registration_requested",
          organizationId: reg.event.organizationId,
          volunteerId: reg.volunteerId,
          dedupeKey: `waitlist_requested:${reg.id}`,
          recipient: { email: reg.volunteer.email, name: reg.volunteer.firstName },
          data: { volunteerName: reg.volunteer.firstName, eventTitle: reg.event.title, shifts: [shiftWords], editToken: token, orgSlug: reg.event.organization.slug },
        }], tx)
      }
      return enqueueNotifications([{
        kind: "registration_confirmation",
        organizationId: reg.event.organizationId,
        eventKind: reg.event.kind,
        volunteerId: reg.volunteerId,
        dedupeKey: `waitlist_confirmed:${reg.id}`,
        recipient: { email: reg.volunteer.email, name: reg.volunteer.firstName },
        data: {
          volunteerName: reg.volunteer.firstName,
          eventTitle: reg.event.title,
          eventId: reg.event.id,
          shifts: [{ ...shiftWords, ...pickShiftInfo(reg.shift, reg.event) }],
          editToken: token,
          orgSlug: reg.event.organization.slug,
          cancelNotice: cancelPolicySentence(frenchCancelDeadline, reg.event, reg.event.organization.name),
        },
      }], tx)
    })
  } catch (e) {
    // Their own offer, from their own link: the details are theirs. The offer stays until it expires
    // or is declined; nothing changed.
    if (e instanceof WaitlistOverlapError) return NextResponse.json(overlapWithExisting(e.label).body, { status: 409 })
    if (e instanceof WorkloadRefusalError) {
      return NextResponse.json({ ...workloadRefusalBody(e.verdict, frenchWorkload("refusal.offer")), refusal: workloadRefusalOf(e.verdict) }, { status: 409 })
    }
    throw e
  }
  if (!outboxIds) {
    return offerGone()
  }

  // Link back to the offer that made this possible, itself already linked to whatever
  // cancellation freed the spot — closes the causal chain for narrative mode.
  const offerLog = await prisma.eventLog.findFirst({
    where: { eventId: reg.eventId, entityType: "Registration", entityId: reg.id, action: "registration.waitlist_offered" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  })

  await logEvent({
    eventId: reg.eventId,
    actor: { type: "volunteer", id: reg.volunteerId },
    action: "registration.waitlist_confirmed",
    entityType: "Registration",
    entityId: reg.id,
    changes: { status: { from: "offered", to: next } },
    causedByLogId: offerLog?.id,
  })

  deliverAfterResponse(outboxIds)

  return NextResponse.json({ success: true, editToken: token, requested: next === "requested" })
}

const offerGone = () => NextResponse.json({ error: page("errors.offer_gone"), code: "offer_gone" }, { status: 404 })

/** The offered place clashes with a mission the person holds (#1783); the offer stays. */
class WaitlistOverlapError extends Error {
  constructor(readonly label: string | null) {
    super("overlap")
  }
}
