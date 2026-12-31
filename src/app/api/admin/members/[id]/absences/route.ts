// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { notFoundResponse } from "@/lib/api-error"
import { orgTimeZone } from "@/lib/time-zone"
import { todayInZone } from "@/lib/volunteer-absence"
import { frenchAbsences } from "@/lib/member-absence-answer"
import { currentAbsences, previewAbsence, saveAbsence } from "@/lib/volunteer-absence-server"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("memberAnswers")

/**
 * A member's long absences, from the organisation side (#1923, lot 5c). GET lists the absences
 * not over yet; POST with `preview: true` says what recording would cancel, without writing; POST
 * records one or changes one (`absenceId`), through the same rules as the member's own page, on
 * their behalf. Owners and organisers (requireOrgSession): an absence reaches every event of the
 * organisation, beyond a sector leader's scope. Every read and write is scoped to the session's
 * organisation: a member of another one is « not found ».
 */

const id = z.string().trim().min(1).max(100)
const saveSchema = z.object({
  fromDay: z.string().max(10).optional(),
  untilDay: z.string().max(10),
  absenceId: id.optional(),
  preview: z.boolean().optional(),
})

type Guard = Exclude<Awaited<ReturnType<typeof requireOrgSession>>, NextResponse>

async function zoneOf(guard: Guard) {
  return orgTimeZone(await guard.db.organization.findUnique({ where: { id: guard.organizationId }, select: { timeZone: true } }))
}

/** The member, read through the organisation-scoped client: another organisation's is null. */
function memberOf(guard: Guard, memberId: string) {
  return guard.db.volunteer.findFirst({ where: { id: memberId, erasedAt: null, mergedIntoId: null }, select: { id: true } })
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id: memberId } = await params
  if (!(await memberOf(guard, memberId))) return notFoundResponse(say("notFound"))
  const timeZone = await zoneOf(guard)
  const now = new Date()
  const absences = await currentAbsences({ volunteerId: memberId, organizationId: guard.organizationId }, timeZone, now)
  return NextResponse.json({ absences, today: todayInZone(now, timeZone) })
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const parsed = saveSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: common("invalidDemand") }, { status: 400 })
  const { id: memberId } = await params
  if (!(await memberOf(guard, memberId))) return notFoundResponse(say("notFound"))
  const timeZone = await zoneOf(guard)
  const owner = { volunteerId: memberId, organizationId: guard.organizationId }
  const raw = { fromDay: parsed.data.fromDay, untilDay: parsed.data.untilDay }
  const now = new Date()

  if (parsed.data.preview) {
    const out = await previewAbsence({ owner, raw, absenceId: parsed.data.absenceId, timeZone: timeZone, now })
    if (out.kind === "not_found") return notFoundResponse(say("absence.notFound"))
    if (out.kind === "invalid") return NextResponse.json({ error: frenchAbsences(`refused.${out.error}`), code: out.error }, { status: 422 })
    return NextResponse.json({ range: out.range, cancel: out.cancel, keep: out.keep })
  }

  const out = await saveAbsence({
    owner, raw, absenceId: parsed.data.absenceId,
    actor: { type: "admin", id: guard.session.user?.id ?? "" },
    timeZone: timeZone, now,
  })
  if (out.kind === "not_found") return notFoundResponse(say("absence.notFound"))
  if (out.kind === "invalid") return NextResponse.json({ error: frenchAbsences(`refused.${out.error}`), code: out.error }, { status: 422 })
  return NextResponse.json({ absence: out.absence, cancelled: out.cancelledLines, kept: out.keptLines, emailQueued: out.emailQueued })
}
