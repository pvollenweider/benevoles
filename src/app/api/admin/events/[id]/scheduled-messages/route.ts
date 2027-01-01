// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE } from "@/i18n/locales"
import { inLanguage } from "@/i18n/language-scope"
import { scheduleSchema } from "@/lib/targeted-message-schema"
import { NextResponse } from "next/server"
import { serverTexts } from "@/i18n/answers"
import { DraftGoneError, DRAFT_GONE, consumeMcpDraft } from "@/lib/message-draft-consume"
import { requireOrgSession } from "@/lib/auth-guard"
import { validationError, notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { rateLimit } from "@/lib/rate-limit"
import { adminActor, logEvent } from "@/lib/event-log"
import { MESSAGE_RATE_LIMIT } from "@/lib/targeted-message"
import { buildTargetedMessage, sectorAudienceAvailable, SECTOR_AUDIENCE_NOT_FOUND } from "@/lib/targeted-message-build"
import { targetedMessageAnswerTexts } from "@/lib/targeted-message-answer"
import { sendProblems } from "@/lib/message-template"
import { formatScheduledFor, scheduledInstant, scheduleProblem } from "@/lib/scheduled-message"
import { orgTimeZone } from "@/lib/time-zone"
import { eventKindOf } from "@/lib/event-kind"
import { messageVariableTexts } from "@/lib/message-variables-answer"

const common = serverTexts("commonAnswers")
const say = serverTexts("messageAnswers")

/**
 * POST /api/admin/events/[id]/scheduled-messages (#1019): schedules a targeted message for a date
 * and time in the organisation's time zone. Only the intent is stored (audience selector, text,
 * push option); the outbox cron computes the recipients and sends it when due. Past times, an
 * archived event, a shift of another event and unknown template variables are refused here, and
 * checked again when it goes.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard
  const { id } = await params

  const parsed = scheduleSchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })
  const { audience, subject, message, push, date, time, draftId } = parsed.data

  const event = await db.event.findFirst({
    where: { id },
    select: { id: true, title: true, slug: true, kind: true, organizationId: true, publicStatus: true, organization: { select: { name: true, slug: true, timeZone: true } } },
  })
  if (!event) return notFoundResponse(common("eventNotFound"))
  if (event.publicStatus === "archived") return NextResponse.json({ error: say("scheduled.archived") }, { status: 400 })

  const timeZone = orgTimeZone(event.organization)
  const now = new Date()
  const problem = scheduleProblem(targetedMessageAnswerTexts, { date, time }, timeZone, now)
  if (problem) return NextResponse.json({ error: problem.message, field: problem.field }, { status: 400 })

  if (audience.kind === "shift") {
    const shift = await db.shift.findFirst({ where: { id: audience.shiftId, eventId: id, status: { not: "cancelled" } }, select: { id: true } })
    if (!shift) return NextResponse.json({ error: say("shiftUnknown") }, { status: 400 })
  }
  if (audience.kind === "sector" && !(await sectorAudienceAvailable(db, id, audience.sectorId))) {
    return NextResponse.json({ error: SECTOR_AUDIENCE_NOT_FOUND() }, { status: 400 })
  }
  const problems = sendProblems(messageVariableTexts(eventKindOf(event.kind)), `${subject}\n${message}`, audience.kind)
  if (problems.length > 0) return NextResponse.json({ error: problems.join(" ") }, { status: 400 })

  // Shared with the immediate sends: a stuck button can't flood the queue for later either.
  const rl = await rateLimit(`org:${organizationId}`, "targeted-message", MESSAGE_RATE_LIMIT, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse(say("scheduled.tooMany"))

  // The label of the audience and today's count, for the list and the log; the recipients
  // themselves are computed again when it goes.
  const { recipients, label, storedLabel, sectorGone } = await buildTargetedMessage(db, event, audience, subject, message)
  if (sectorGone) return NextResponse.json({ error: SECTOR_AUDIENCE_NOT_FOUND() }, { status: 400 })
  const scheduledFor = scheduledInstant(date, time, timeZone)
  let created: { id: string }
  try {
    created = await db.$transaction(async (tx) => {
      // An assistant's draft (lot 4) is consumed when it is scheduled, or nothing is scheduled.
      await consumeMcpDraft(tx, organizationId, id, draftId)
      return tx.scheduledMessage.create({
        data: {
          organizationId,
          eventId: id,
          authorId: guard.session.user?.id ?? null,
          authorName: guard.session.user?.name || guard.session.user?.email || "Organisateur",
          subject,
          message,
          audience,
          audienceLabel: storedLabel,
          push: !!push,
          scheduledFor,
        },
        select: { id: true },
      })
    })
  } catch (error) {
    if (error instanceof DraftGoneError) return NextResponse.json({ error: DRAFT_GONE() }, { status: 409 })
    throw error
  }

  const sayWhen = () => `${formatScheduledFor(targetedMessageAnswerTexts, scheduledFor, timeZone, now)} (${timeZone})`
  const when = sayWhen()
  await logEvent({
    eventId: id,
    actor: adminActor(guard.session),
    action: "message.scheduled",
    entityType: "Event",
    entityId: id,
    changes: {
      audience: { from: null, to: storedLabel },
      subject: { from: null, to: subject },
      scheduledFor: { from: null, to: inLanguage(DEFAULT_LOCALE, sayWhen) },
    },
  })

  return NextResponse.json({ id: created.id, scheduledFor: scheduledFor.toISOString(), when, audience: label, recipients: recipients.length }, { status: 201 })
}
