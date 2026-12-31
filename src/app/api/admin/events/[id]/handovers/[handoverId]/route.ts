// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { decideHandover } from "@/lib/series-handover-server"

const say = frenchAnswers("registrationAnswers")

/**
 * An organiser validates or refuses a series handover waiting for them (#1923, lot 5d-4). Every
 * rule runs again; a validation never overrides one. Org-scoped: a handover of another
 * organisation's event answers as unknown, and nothing is decided. A second click, or another
 * organiser's decision first, answers `gone`.
 */
const schema = z.object({ approve: z.boolean() }).strict()

export async function POST(req: Request, { params }: { params: Promise<{ id: string; handoverId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId, session } = guard
  const { id, handoverId } = await params
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: say("handover") }, { status: 400 })
  const handover = await db.seriesHandover.findFirst({ where: { id: handoverId, eventId: id }, select: { id: true } })
  if (!handover) return notFoundResponse()
  const out = await decideHandover({ organizationId, eventId: id, handoverId, approve: parsed.data.approve, adminId: session.user?.id ?? "", now: new Date() })
  if (out.kind === "not_found") return notFoundResponse()
  // What the panel says: the outcome and, for a refusal by the rules, why. Nothing personal.
  return NextResponse.json(out.kind === "refused" ? { kind: out.kind, reason: out.reason } : { kind: out.kind })
}
