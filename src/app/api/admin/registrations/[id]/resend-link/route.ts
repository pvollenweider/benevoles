// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { eventKindOf } from "@/lib/event-kind"
import { requireOrgSession } from "@/lib/auth-guard"
import { notFoundResponse } from "@/lib/api-error"
import { resendManagementLinks } from "@/lib/admin-registration-actions"
import { registrationToken } from "@/lib/token-vault"

const say = frenchAnswers("registrationAnswers")

// Lets an admin resend a volunteer their own personal management link (/my/[token]) — e.g. when
// they accidentally deleted the confirmation email that carried it. Any of a volunteer's active
// registrations for the event carries an editToken that, once visited, resolves the volunteer
// and lists every active registration they have for that event — so resending any one of them is
// enough to fully restore access, not just to the specific shift this row happens to be.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id } = await params

  const owned = await db.registration.findFirst({ where: { id }, select: { id: true, status: true } })
  if (!owned) return notFoundResponse()
  if (owned.status !== "active") {
    return NextResponse.json({ error: say("inactive") }, { status: 409 })
  }

  const registration = await db.registration.findUniqueOrThrow({
    where: { id },
    include: {
      volunteer: { select: { id: true, firstName: true, lastName: true, email: true } },
      event: { select: { id: true, title: true, kind: true, organizationId: true, organization: { select: { slug: true } } } },
    },
  })

  if (!registration.volunteer.email) {
    return NextResponse.json({ error: frenchAnswers("registrationAnswers", eventKindOf(registration.event.kind))("noEmail") }, { status: 400 })
  }

  // Through the outbox (#1844), like the bulk action: an email held by a sending limit waits
  // instead of failing, and shows in « Emails envoyés ».
  await resendManagementLinks(db, [{
    editToken: registrationToken.reveal(registration),
    volunteer: registration.volunteer,
    event: registration.event,
    organizationId: registration.event.organizationId,
  }])

  return NextResponse.json({ success: true })
}
