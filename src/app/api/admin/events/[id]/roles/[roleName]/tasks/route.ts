// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { eventKindOf } from "@/lib/event-kind"
import { notFoundResponse, validationError } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { taskListProblem } from "@/lib/poste-tasks"
import { savePosteTasks } from "@/lib/poste-tasks-server"
import { frenchPosteSettings } from "@/lib/poste-settings-answer"
import { taskListProblemText } from "@/lib/poste-task-text"

const say = frenchAnswers("planningAnswers")

/**
 * The tasks of a poste (#1928), from its editor: PUT the whole list as edited, with the list it was
 * loaded with (`known`). The event log keeps how many tasks, never their text.
 */

type Ctx = { params: Promise<{ id: string; roleName: string }> }

const id = z.string().min(1).max(100)
const putSchema = z.object({
  tasks: z.array(z.object({ id: id.optional(), label: z.string().max(1000) })).max(100),
  known: z.array(z.object({ id, label: z.string().max(1000) })).max(100),
})

export async function PUT(req: Request, ctx: Ctx) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id: eventId, roleName } = await ctx.params
  const event = await guard.db.event.findFirst({ where: { id: eventId }, select: { id: true, kind: true } })
  if (!event) return notFoundResponse()
  const parsed = putSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return validationError(parsed.error)
  const problem = taskListProblem(parsed.data.tasks.map((t) => t.label))
  if (problem) return NextResponse.json({ index: problem.index, error: taskListProblemText(frenchPosteSettings, problem) }, { status: 400 })
  const result = await savePosteTasks(event.id, roleName, parsed.data.tasks, parsed.data.known, new Date())
  if (result.status === "no_poste") return notFoundResponse(frenchAnswers("planningAnswers", eventKindOf(event.kind))("poste.notFound"))
  if (result.status === "anonymised") return NextResponse.json({ error: say("tasks.anonymised") }, { status: 409 })
  if (result.status !== "saved") {
    const error = result.status === "ticked"
      ? say("tasks.ticked")
      : say("tasks.changed")
    return NextResponse.json({ error, code: result.status, tasks: result.tasks, taskId: result.taskId }, { status: 409 })
  }
  await logEvent({
    eventId: event.id, actor: adminActor(guard.session), action: "postetasks.updated", entityType: "Event", entityId: event.id,
    changes: { roleName: { from: roleName, to: roleName }, posteTasks: { from: result.before, to: result.tasks.length } },
  })
  return NextResponse.json({ tasks: result.tasks })
}
