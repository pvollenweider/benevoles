// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor } from "@/lib/event-log"
import { addSectorLeader } from "@/lib/admin-registration-actions"
import { z } from "zod"
import { validationError, notFoundResponse } from "@/lib/api-error"
import { SECTOR_LEADER_ADMIN_SELECT } from "@/lib/admin-row-selects"
import { canAdoptBeta } from "@/lib/beta-access"
import { eventKindOf } from "@/lib/event-kind"

const say = frenchAnswers("planningAnswers")

// One poste (`roleName`, as before #1169) or one sector (`sectorId`, once the event adopted sectors): exactly one.
const postSchema = z.object({
  roleName: z.string().min(1).max(100).optional(),
  sectorId: z.string().min(1).max(100).optional(),
  name: z.string().min(1).max(100),
  email: z.string().trim().toLowerCase().email(),
}).refine((d) => (d.roleName === undefined) !== (d.sectorId === undefined), { message: say("leader.choose"), path: ["roleName"] })

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id: eventId } = await params
  const event = await db.event.findFirst({ where: { id: eventId }, select: { id: true } })
  if (!event) return notFoundResponse()

  const leaders = await db.sectorLeader.findMany({
    where: { eventId },
    // Never the link token's hash or encrypted copy (#1009): the page only needs who leads what.
    select: SECTOR_LEADER_ADMIN_SELECT,
    orderBy: [{ roleName: "asc" }, { createdAt: "asc" }],
  })
  return NextResponse.json(leaders)
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id: eventId } = await params
  const body = await req.json().catch(() => null)
  const parsed = postSchema.safeParse(body)
  if (!parsed.success) return validationError(parsed.error)

  const event = await db.event.findFirst({
    where: { id: eventId },
    select: { title: true, kind: true, organization: { select: { slug: true } } },
  })
  if (!event) return notFoundResponse()

  // A sector leader (#1169) follows the event's sectors: refused while the organisation's links are
  // not open. The event's sectors and adoption are checked under their locks by addSectorLeader.
  if (parsed.data.sectorId && !(await canAdoptBeta(guard.organizationId, "sectorLeaders"))) {
    return NextResponse.json({ error: say("leader.closed") }, { status: 403 })
  }

  // Same path as the bulk "Rendre responsable" on the registrations list (#292).
  const result = await addSectorLeader(
    db,
    { organizationId: guard.organizationId, actor: adminActor(guard.session), event: { id: eventId, ...event } },
    parsed.data,
  )
  if (result.status === "exists") return NextResponse.json({ error: parsed.data.sectorId ? say("leader.sectorAlready") : frenchAnswers("planningAnswers", eventKindOf(event.kind))("leader.posteAlready") }, { status: 409 })
  if (result.status === "refused") return NextResponse.json({ error: result.error, field: "scope" }, { status: result.httpStatus })

  return NextResponse.json(result.leader, { status: 201 })
}
