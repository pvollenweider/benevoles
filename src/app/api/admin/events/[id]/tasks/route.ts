// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { isVolunteering } from "@/lib/event-kind"
import { NextResponse } from "next/server"
import { z } from "zod"
import { notFoundResponse, validationError } from "@/lib/api-error"
import { requireFrontDeskOrOrganizer } from "@/lib/auth-guard"
import { readDayTasks, setTaskDone } from "@/lib/poste-tasks-server"
import { sectorFilterOfRequest } from "@/lib/sector-filter-data"
import type { OrgScopedPrisma } from "@/lib/prisma-org"
import { orgTimeZone } from "@/lib/time-zone"

const say = frenchAnswers("registrationAnswers")

/**
 * « Tâches des équipes » of « Jour J » (#1928), for the organisers and the front desk: GET the lists
 * that can be ticked now, POST one task done or not on one shift. Nothing about people.
 */

type Ctx = { params: Promise<{ id: string }> }

async function openEvent(db: OrgScopedPrisma, id: string) {
  const event = await db.event.findFirst({ where: { id }, select: { kind: true, publicStatus: true, personalDataAnonymizedAt: true, organization: { select: { timeZone: true } } } })
  return event && { timeZone: orgTimeZone(event.organization), open: isVolunteering(event) && event.publicStatus !== "archived" && !event.personalDataAnonymizedAt }
}

export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const guard = await requireFrontDeskOrOrganizer(id)
  if (guard instanceof NextResponse) return guard
  const e = await openEvent(guard.db, id)
  if (!e) return notFoundResponse()
  const sector = await sectorFilterOfRequest(guard.db, id, req)
  if (!sector) return notFoundResponse()
  return NextResponse.json({ shifts: e.open ? await readDayTasks(guard.db, id, sector.shiftWhere, new Date(), e.timeZone) : [] }, { headers: { "Cache-Control": "no-store" } })
}

const postSchema = z.object({ shiftId: z.string().min(1).max(100), taskId: z.string().min(1).max(100), done: z.boolean() })

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const guard = await requireFrontDeskOrOrganizer(id)
  if (guard instanceof NextResponse) return guard
  const e = await openEvent(guard.db, id)
  if (!e) return notFoundResponse()
  const parsed = postSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return validationError(parsed.error)
  const result = e.open ? await setTaskDone(id, parsed.data, new Date(), e.timeZone) : "closed"
  if (result === "closed") return NextResponse.json({ error: say("tasks.closed"), code: result }, { status: 409 })
  if (result === "no_task") return NextResponse.json({ error: say("tasks.retired"), code: result }, { status: 409 })
  return NextResponse.json({ done: parsed.data.done })
}
