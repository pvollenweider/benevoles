// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { eventKindOf } from "@/lib/event-kind"
import { questionChangeProblem } from "@/lib/question-rules"
import { parentEditProblem } from "@/lib/question-rules"
import { questionAnswerConditionProblem, questionAnswerConditionDeletionProblem } from "@/lib/question-rules"
import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { validationError, notFoundResponse } from "@/lib/api-error"
import { adminActor, logEvent } from "@/lib/event-log"

import { questionSchema } from "@/lib/event-questions-schema"
import { questionRoleProblem } from "@/lib/question-role"
import { liveRoleNames } from "@/lib/question-role-data"
import { conditionText } from "@/lib/event-questions"
import { refusalBody } from "@/lib/question-answer"
import { followUpProblem, normalisedShowIf } from "@/lib/question-follow-up"
import { activeQuestions, normalisePositions } from "@/lib/question-follow-up-data"
import { SCOPE_EVENT, detachedScope, scopeLogText, scopeProblem } from "@/lib/question-scope"
import { answerConditionDependents } from "@/lib/role-answer"

const say = frenchAnswers("eventAnswers")

type Params = { params: Promise<{ id: string; questionId: string }> }

type Guard = Exclude<Awaited<ReturnType<typeof requireOrgSession>>, NextResponse>

async function load(guard: Guard, id: string, questionId: string) {
  return guard.db.eventQuestion.findFirst({
    where: { id: questionId, eventId: id, archivedAt: null },
    select: {
      id: true, label: true, type: true, options: true, required: true, minValue: true, maxValue: true, roleName: true, parentId: true, showIfValues: true, displayScope: true, displayRoleNames: true,
      // The parent's scope (#1140): what a follow-up detached from it starts from.
      parent: { select: { displayScope: true, displayRoleNames: true } },
      answers: { select: { values: true } },
      event: { select: { kind: true } },
      // Its active follow-ups (#1016): what an edit must keep, what a removal carries along.
      followUps: { where: { archivedAt: null }, select: { id: true, label: true, showIfValues: true, _count: { select: { answers: true } } } },
    },
  })
}

/** The condition of a follow-up as the event log says it, null without a parent. */
async function conditionOf(guard: Guard, eventId: string, parentId: string | null | undefined, values: string[] | undefined): Promise<string | null> {
  if (!parentId) return null
  const parent = await guard.db.eventQuestion.findFirst({ where: { id: parentId, eventId }, select: { label: true } })
  return parent ? conditionText(values ?? [], parent.label) : null
}

/** Edits a question (#483); its type and the options somebody chose are kept under answers. */
export async function PATCH(req: Request, { params }: Params) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id, questionId } = await params
  const existing = await load(guard, id, questionId)
  if (!existing) return notFoundResponse(say("questions.notFound"))

  const parsed = questionSchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })

  const used = [...new Set(existing.answers.flatMap((a) => a.values))]
  const problem = questionChangeProblem(existing, parsed.data, used, existing.answers.length, eventKindOf(existing.event.kind))
  if (problem) return NextResponse.json({ error: problem }, { status: 409 })

  // A poste of this very event (#984, part 3); the one it already has stays allowed unchanged.
  const { roleName } = parsed.data
  const live = (roleName && roleName !== existing.roleName) || parsed.data.displayRoleNames?.length ? await liveRoleNames(guard.db, id) : []
  const roleProblem = roleName && roleName !== existing.roleName ? questionRoleProblem(roleName, live, existing.roleName) : null
  if (roleProblem) return NextResponse.json({ ...refusalBody(roleProblem, eventKindOf(existing.event.kind)), field: "roleName" }, { status: 400 })

  // A parent keeps what its follow-ups' conditions use (#1016).
  const followUps = existing.followUps ?? []
  const parentProblem = parentEditProblem(parsed.data, followUps)
  if (parentProblem) return NextResponse.json({ error: parentProblem }, { status: 409 })

  // Its own condition (#1016): a parent of this event, one level, locked once answered.
  const data = { ...parsed.data }
  if (data.parentId !== undefined) {
    const questions = data.parentId ? await activeQuestions(guard.db, id) : []
    const problem = followUpProblem(
      { selfId: questionId, parentId: data.parentId ?? null, showIfValues: data.showIfValues ?? [] },
      questions,
      { parentId: existing.parentId ?? null, showIfValues: existing.showIfValues ?? [], answerCount: existing.answers.length },
    )
    if (problem) return NextResponse.json({ ...refusalBody(problem, eventKindOf(existing.event.kind)), field: "parentId" }, { status: 400 })
    const parent = questions.find((q) => q.id === data.parentId)
    if (parent) data.showIfValues = normalisedShowIf(parent, data.showIfValues ?? [])
  }

  // Who is asked (#1140). A follow-up follows its parent's scope and stores none; one detached from
  // its parent without a scope sent keeps the audience it had, its former parent's; otherwise the
  // postes must be this event's (or ones it already had), at least one.
  const parentAfter = data.parentId !== undefined ? data.parentId : (existing.parentId ?? null)
  if (parentAfter) {
    data.displayScope = SCOPE_EVENT
    data.displayRoleNames = []
  } else if (existing.parentId && data.displayScope === undefined) {
    Object.assign(data, detachedScope(existing.parent ?? undefined))
  } else if (data.displayScope !== undefined) {
    // A follow-up detached is judged against the audience it had, its former parent's.
    const before = existing.parentId ? (existing.parent ?? undefined) : existing
    const problem = scopeProblem({ displayScope: data.displayScope, displayRoleNames: data.displayRoleNames ?? [] }, live, before)
    if (problem) return NextResponse.json({ ...refusalBody(problem, eventKindOf(existing.event.kind)), field: "displayScope" }, { status: 400 })
  }

  // A poste reserved by this question's answer (#962) keeps it a choice question asked to every
  // volunteer, with every accepted answer still among its choices. Refused with the poste's name.
  // Cancelled postes remain dependencies: they can be reopened later. Only an edit that can change
  // the condition reads them; a label or an unrelated field doesn't.
  const touchesCondition = data.type !== undefined || data.options !== undefined || data.parentId !== undefined
    || data.displayScope !== undefined || data.displayRoleNames !== undefined
  if (touchesCondition) {
    const dependents = answerConditionDependents(await guard.db.shift.findMany({
      where: { eventId: id, reservedQuestionId: questionId },
      select: { roleName: true, reservedQuestionId: true, reservedAnswers: true },
    }), questionId)
    if (dependents.length > 0) {
      const after = {
        ...existing,
        ...data,
        parentId: data.parentId !== undefined ? data.parentId : existing.parentId,
        displayScope: data.displayScope !== undefined ? data.displayScope : existing.displayScope,
      }
      const conditionProblem = questionAnswerConditionProblem(after, dependents, eventKindOf(existing.event.kind))
      if (conditionProblem) return NextResponse.json({ error: conditionProblem }, { status: 409 })
    }
  }

  const select = { id: true, label: true, type: true, options: true, required: true, minValue: true, maxValue: true, roleName: true, parentId: true, showIfValues: true, displayScope: true, displayRoleNames: true, position: true, _count: { select: { answers: true } } } as const
  let question = await guard.db.eventQuestion.update({ where: { id: questionId }, data, select })
  const parentChanged = data.parentId !== undefined && (existing.parentId ?? null) !== (question.parentId ?? null)
  if (parentChanged && question.parentId) {
    // Moved right after its new parent.
    await normalisePositions(guard.db, id)
    question = (await guard.db.eventQuestion.findFirst({ where: { id: questionId, eventId: id }, select })) ?? question
  }
  const roleChanged = (existing.roleName ?? null) !== (question.roleName ?? null)
  // A follow-up's own scope is not its audience (its parent's is): only said for a question without one.
  const scopeBefore = existing.parentId ? scopeLogText(existing.parent ?? {}) : scopeLogText(existing)
  const scopeAfter = question.parentId ? scopeBefore : scopeLogText(question)
  const before = await conditionOf(guard, id, existing.parentId, existing.showIfValues)
  const after = await conditionOf(guard, id, question.parentId, question.showIfValues)
  await logEvent({
    eventId: id, actor: adminActor(guard.session), action: "question.updated", entityType: "EventQuestion", entityId: questionId,
    changes: {
      label: { from: existing.label, to: question.label },
      ...(roleChanged ? { roleName: { from: existing.roleName ?? null, to: question.roleName ?? null } } : {}),
      ...(before !== after ? { condition: { from: before, to: after } } : {}),
      ...(scopeBefore !== scopeAfter ? { displayScope: { from: scopeBefore, to: scopeAfter } } : {}),
    },
  })
  return NextResponse.json(question)
}

/**
 * Removes a question: deleted when unanswered, archived otherwise so its answers stay (#483). Its
 * follow-ups (#1016) go with it, each the same way: without their parent they would mean nothing.
 */
export async function DELETE(_req: Request, { params }: Params) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id, questionId } = await params
  const existing = await load(guard, id, questionId)
  if (!existing) return notFoundResponse(say("questions.notFound"))

  // A poste reserved by this question's answer (#962): deleting or archiving it would silently open
  // the poste. Cancelled postes count too because they can be reopened. Refused with the poste's
  // name until its condition is removed.
  const dependents = answerConditionDependents(await guard.db.shift.findMany({
    where: { eventId: id, reservedQuestionId: questionId },
    select: { roleName: true, reservedQuestionId: true, reservedAnswers: true },
  }), questionId)
  const deletionProblem = questionAnswerConditionDeletionProblem(dependents, eventKindOf(existing.event.kind))
  if (deletionProblem) return NextResponse.json({ error: deletionProblem }, { status: 409 })

  const now = new Date()
  const followUps = existing.followUps ?? []
  const removed = [
    ...followUps.map((f) => ({ id: f.id, label: f.label, archived: f._count.answers > 0 })),
    { id: questionId, label: existing.label, archived: existing.answers.length > 0 },
  ]
  // Follow-ups first: a parent deleted first would leave them unconditional for an instant.
  await guard.db.$transaction(removed.map((r) => r.archived
    ? guard.db.eventQuestion.update({ where: { id: r.id }, data: { archivedAt: now } })
    : guard.db.eventQuestion.delete({ where: { id: r.id } })))
  for (const r of removed) {
    await logEvent({ eventId: id, actor: adminActor(guard.session), action: "question.removed", entityType: "EventQuestion", entityId: r.id, changes: { label: { from: r.label, to: null } } })
  }
  return NextResponse.json({ archived: existing.answers.length > 0, followUps: followUps.map((f) => ({ id: f.id, label: f.label, archived: f._count.answers > 0 })) })
}
