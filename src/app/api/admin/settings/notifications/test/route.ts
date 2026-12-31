// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { tooManyRequestsResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { deliverAfterResponse, enqueueNotifications } from "@/lib/notifications/outbox"
import { rateLimit } from "@/lib/rate-limit"
// The Organization row isn't a tenant-scoped model: read by its own id, from the session.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"

const say = frenchAnswers("settingsAnswers")

/**
 * Sends a test email to the admin who asks (#381): the same template as a message to
 * volunteers, so what arrives shows the sender, the reply-to and the rendering for real.
 */
export async function POST() {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { organizationId, session } = guard
  const email = session.user?.email
  if (!email) return NextResponse.json({ error: say("testEmail.noAddress") }, { status: 400 })

  const rl = await rateLimit(`org:${organizationId}`, "notification-test", 5, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse(say("testEmail.tooMany"))

  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true, slug: true, replyToEmail: true } })
  const name = session.user?.name ?? "Admin"
  const ids = await enqueueNotifications([{
    kind: "targeted_message",
    organizationId,
    recipient: { email, name },
    data: {
      volunteerName: name,
      eventTitle: say("testEmail.event", { organisation: org?.name ?? say("testEmail.yourOrganisation") }),
      organizationName: org?.name ?? "",
      orgSlug: org?.slug ?? "",
      subject: say("testEmail.subject"),
      message: say("testEmail.message", { organisation: org?.name ?? say("testEmail.yourOrganisation"), replyTo: org?.replyToEmail ?? say("testEmail.defaultReply") }),
      shifts: [],
    },
  }])
  deliverAfterResponse(ids)
  return NextResponse.json({ ok: true, to: email })
}
