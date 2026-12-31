// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor } from "@/lib/event-log"
import { cancelRegistrations } from "@/lib/admin-registration-actions"
import { notFoundResponse } from "@/lib/api-error"

const say = frenchAnswers("registrationAnswers")

// The organiser cancels a place here, with its email and the waitlist offer. Putting one back goes
// through « Rétablir » (restore), a request through its decision (decision). A PATCH that changed
// status and comment in place, without email or transaction, had no caller and was removed (#1882).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id } = await params

  const owned = await db.registration.findFirst({ where: { id }, select: { id: true, eventId: true, shiftId: true, status: true } })
  if (!owned) return notFoundResponse()

  // Same path as the bulk "Retirer de leur créneau" (#292), the same statuses (#1800): nothing else
  // is a place to remove.
  const removed = await cancelRegistrations(db, adminActor(guard.session), [owned])
  if (removed.length === 0) return NextResponse.json({ error: say("noPlace") }, { status: 409 })

  return NextResponse.json({ success: true })
}
