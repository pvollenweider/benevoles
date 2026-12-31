// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { sendMemberInvite } from "@/lib/notification-helpers"
import { rateLimit } from "@/lib/rate-limit"
import { INVITE_TEST_LIMIT, INVITE_TEST_RATE_ERROR, INVITE_TEST_WINDOW_MS, inviteTestFailure } from "@/lib/invite-test-email"
import { z } from "zod"
import { formatCalendarDay } from "@/lib/utils"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("messageAnswers")

const schema = z.object({
  email: z.string().email(),
})

/**
 * Sends a preview of the member invitation to an address the organiser types (#1045): for the
 * organisation of the session, so a space awaiting validation can only reach its own confirmed
 * administrators, and within a small quota per organisation.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard

  const { id: eventId } = await params

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: common("invalidEmail") }, { status: 400 })

  const event = await db.event.findFirst({
    where: { id: eventId },
    include: { organization: { select: { name: true, slug: true, registrantWord: true } } },
  })
  if (!event) return notFoundResponse(common("eventUnknownDot"))

  const rl = await rateLimit(`org:${organizationId}`, "invitation-test", INVITE_TEST_LIMIT, INVITE_TEST_WINDOW_MS)
  if (!rl.ok) return tooManyRequestsResponse(INVITE_TEST_RATE_ERROR)

  const result = await sendMemberInvite({
    to: parsed.data.email,
    memberName: say("testInvitation.name"),
    organizationName: event.organization.name,
    registrantWord: event.organization.registrantWord,
    eventKind: event.kind,
    eventTitle: event.title,
    eventDate: formatCalendarDay(event.startDate),
    eventLocation: event.location,
    orgSlug: event.organization.slug,
    eventSlug: event.slug,
    message: say("testInvitation.note"),
    token: "test-token-preview",
    organizationId,
  })

  if (!result.ok) {
    const failure = inviteTestFailure(result)
    return NextResponse.json({ error: failure.error }, { status: failure.status })
  }
  return NextResponse.json({ ok: true })
}
