// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE } from "@/i18n/locales"
import { inLanguage } from "@/i18n/language-scope"
import { NextResponse } from "next/server"
import { serverTexts } from "@/i18n/answers"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { targetedMessageAnswerTexts } from "@/lib/targeted-message-answer"
import { formatScheduledFor } from "@/lib/scheduled-message"
import { orgTimeZone } from "@/lib/time-zone"

const say = serverTexts("messageAnswers")

/**
 * POST /api/admin/events/[id]/scheduled-messages/[scheduledId]/cancel (#1019): cancels a scheduled
 * message that has not gone yet. The status condition is in the update itself: a message the cron
 * has just claimed is not cancelled (409), and two clicks cancel it once.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string; scheduledId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard
  const { id, scheduledId } = await params

  const scheduled = await db.scheduledMessage.findFirst({ where: { id: scheduledId, eventId: id }, select: { id: true, subject: true, scheduledFor: true, event: { select: { organization: { select: { timeZone: true } } } } } })
  if (!scheduled) return notFoundResponse(say("scheduled.notFound"))

  const { count } = await db.scheduledMessage.updateMany({
    where: { id: scheduled.id, eventId: id, status: "scheduled" },
    data: {
      status: "cancelled",
      cancelledAt: new Date(),
      cancelledByName: guard.session.user?.name || guard.session.user?.email || "Organisateur",
    },
  })
  if (count === 0) return NextResponse.json({ error: say("scheduled.tooLate") }, { status: 409 })

  const timeZone = orgTimeZone(scheduled.event.organization)

  await logEvent({
    eventId: id,
    actor: adminActor(guard.session),
    action: "message.schedule_cancelled",
    entityType: "Event",
    entityId: id,
    changes: {
      subject: { from: scheduled.subject, to: null },
      scheduledFor: { from: inLanguage(DEFAULT_LOCALE, () => `${formatScheduledFor(targetedMessageAnswerTexts, scheduled.scheduledFor, timeZone, new Date())} (${timeZone})`), to: null },
    },
  })
  return NextResponse.json({ cancelled: true })
}
