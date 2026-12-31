// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { notFoundResponse } from "@/lib/api-error"
import { replySentence } from "@/lib/route-replies"
import { requireOrgSession } from "@/lib/auth-guard"
import { decideSwap } from "@/lib/shift-swap-server"

const say = frenchAnswers("registrationAnswers")

/**
 * An organiser approves or refuses a shift swap waiting for validation (#1174), bound to the
 * request's `revision` shown: a second click or another organiser's decision answers with the
 * current state. Approving runs every rule again; an approval never overrides one.
 */
const schema = z.object({
  approve: z.boolean(),
  revision: z.number().int().min(0),
  /** Dated availability (#1146, lot B): the acknowledgements of received shifts outside declared availability, one per person at most. */
  availabilityAck: z.array(z.string().max(400)).max(2).optional(),
})

export async function POST(req: Request, { params }: { params: Promise<{ id: string; requestId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId, session } = guard
  const { id, requestId } = await params
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: say("swap.decision") }, { status: 400 })
  const request = await db.shiftSwapRequest.findFirst({ where: { id: requestId, eventId: id }, select: { id: true } })
  if (!request) return notFoundResponse(replySentence("swapNotFound"))
  const result = await decideSwap(db, { organizationId, requestId, adminId: session.user?.id ?? "", approve: parsed.data.approve, revision: parsed.data.revision, availabilityAck: parsed.data.availabilityAck })
  if (!result.ok) return NextResponse.json({ error: result.error, status: result.status, code: result.code, ...(result.outside ? { outside: result.outside } : {}) }, { status: result.httpStatus })
  return NextResponse.json(result)
}
