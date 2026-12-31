// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { validationError, notFoundResponse } from "@/lib/api-error"
import { orderMatchesLive } from "@/lib/reorder-check"

const say = frenchAnswers("eventAnswers")

// Page ids only, bounded: the event's whole list, each one a scoped update below.
const schema = z.object({ pageIds: z.array(z.string().min(1).max(64)).max(200) })

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id: eventId } = await params
  const parsed = schema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return validationError(parsed.error)
  const { pageIds } = parsed.data

  const event = await db.event.findFirst({ where: { id: eventId }, select: { id: true } })
  if (!event) return notFoundResponse()

  // The whole list or nothing (#1858): a page added or deleted meanwhile would otherwise keep its
  // old position among the new ones. One transaction, in sequence, never half applied.
  const live = await db.eventPage.findMany({ where: { eventId }, select: { id: true } })
  if (!orderMatchesLive(pageIds, live.map((p) => p.id), "exact")) {
    return NextResponse.json({ error: say("pagesChanged") }, { status: 409 })
  }
  await db.$transaction(pageIds.map((pageId, index) => db.eventPage.updateMany({ where: { id: pageId, eventId }, data: { displayOrder: index } })))

  return NextResponse.json({ success: true })
}
