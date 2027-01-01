// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { validationError, notFoundResponse } from "@/lib/api-error"
import { orderMatchesLive } from "@/lib/reorder-check"
import { eventKindOf } from "@/lib/event-kind"

// Role names only, bounded: each one becomes a scoped update below.
const schema = z.object({ roleOrder: z.array(z.string().min(1).max(500)).max(200) })

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard

  const { id } = await params
  const parsed = schema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return validationError(parsed.error)
  const { roleOrder } = parsed.data

  const owned = await db.event.findFirst({ where: { id }, select: { id: true, kind: true } })
  if (!owned) return notFoundResponse()

  // Every poste of the event or nothing (#1858): a poste added meanwhile would otherwise keep its
  // old position among the new ones. One transaction, in sequence, never half applied.
  const live = await db.shift.findMany({ where: { eventId: id }, select: { roleName: true }, distinct: ["roleName"] })
  if (!orderMatchesLive(roleOrder, live.map((s) => s.roleName), "covers")) {
    return NextResponse.json({ error: frenchAnswers("planningAnswers", eventKindOf(owned.kind))("poste.listChanged") }, { status: 409 })
  }
  await db.$transaction(roleOrder.map((roleName, index) => db.shift.updateMany({ where: { eventId: id, roleName, event: { organizationId } }, data: { displayOrder: index * 100 } })))

  return NextResponse.json({ success: true })
}
