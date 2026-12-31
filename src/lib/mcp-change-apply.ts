// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { logEvent, type LogActor, type LogChanges } from "@/lib/event-log"
import { deliverAfterResponse, enqueueNotifications } from "@/lib/notifications/outbox"
import type { NotificationPayload } from "@/lib/notifications/types"
import { isUniqueViolation, lockShifts } from "@/lib/registration-capacity"
import { createSectorInTx, lockEventSectors, updateSectorInTx } from "@/lib/sector-adoption"
import { createdShiftChanges, createShiftRecord, shiftCreateSchema } from "@/lib/shift-create"
import { SHIFT_BEFORE_UPDATE_INCLUDE, shiftUpdateProblem, updateShiftInTx, type ShiftBeforeUpdate } from "@/lib/shift-update"
import { parsedQuestion, questionRefId } from "@/lib/mcp-question-ops"
import { checkProposal, sameBaseline, type NewEventFields, type ProposalOperation } from "@/lib/mcp-change-proposals"
import { conditionText } from "@/lib/event-questions"
import { normalisedShowIf } from "@/lib/question-follow-up"
import { normalisePositionsInTx } from "@/lib/question-follow-up-data"
import { SCOPE_EVENT, scopeLogText } from "@/lib/question-scope"
import { createEventRecord } from "@/lib/event-create"
import { localInputToUtc } from "@/lib/registration-window"
import { localDateTimeToUtc, orgTimeZone } from "@/lib/time-zone"
import { compareCodeUnits } from "./sort-order"

const say = frenchAnswers("planningAnswers")

/**
 * Applying event changes an MCP assistant proposed (#1742, lot 5a), by an organiser in the
 * application. All or nothing, in one transaction:
 *   1. the proposal is read and deleted with the revision and digest the review showed: a second
 *      click, a replay, or a revision made while the organiser was reading finds nothing (409);
 *   2. the event row is locked, then the shifts edited, in the order of their id (the lock the
 *      sign-ups take in registration-capacity.ts), so no sign-up slips between check and write;
 *   3. the operations are checked again against the event as it is now, and the starting state is
 *      compared with the one stored at review: if anything moved, everything is undone (409);
 *   4. the operations go through the same functions as the shift and sector editors, notifications
 *      queued in the same transaction and delivered after the commit.
 * Any refusal throws, which rolls the transaction back: the proposal is not consumed.
 *
 * A proposal with no event (lot 5b) creates it first, as a draft, through the same function as the
 * event form (event-create.ts), then its sectors and shifts; nothing is locked before, there is
 * nothing yet to lock.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

export class ProposalApplyError extends Error {
  constructor(readonly status: 404 | 409, message: string, readonly details: string[] = []) {
    super(message)
  }
}

export const PROPOSAL_GONE = "Cette proposition a déjà été appliquée, rejetée, révisée par l'assistant ou a expiré. Rechargez la page."
export const PROPOSAL_MOVED = "L'événement a changé depuis cette proposition : rien n'a été appliqué. Demandez à l'assistant de la refaire à partir de l'état actuel."

type Logged = { action: "event.created" | "sector.created" | "sector.updated" | "shift.created" | "shift.updated" | "event.sectors_adopted" | "question.created"; entityType: "Shift" | "Sector" | "Event" | "EventQuestion"; entityId: string; changes?: LogChanges }

export type ApplyInput = { organizationId: string; eventId: string | null; proposalId: string; revision: number; digest: string; notify: boolean; actor: LogActor; now?: Date }

export type ApplyResult = { eventId: string; eventCreated: boolean; created: number; edited: number; sectors: number; questions: number; notified: number }

/** The new event's fields as the event form stores them: the sign-up window in the organisation's zone. */
function newEventData(fields: NewEventFields & { op?: string }, timeZone: string) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `op` is not an event field
  const { op, registrationOpensAt, registrationClosesAt, ...rest } = fields
  const toInstant = (v: string | undefined) => (v ? localInputToUtc(v, timeZone, localDateTimeToUtc) : null)
  return { ...rest, title: rest.title.trim(), registrationOpensAt: toInstant(registrationOpensAt), registrationClosesAt: toInstant(registrationClosesAt) }
}

export async function applyProposal(db: Db, input: ApplyInput): Promise<ApplyResult> {
  const now = input.now ?? new Date()
  let outcome: { eventId: string; logs: Logged[]; outboxIds: string[]; created: number; edited: number; sectors: number; questions: number; notified: number; clientName: string }
  try {
    outcome = await db.$transaction(async (tx: Db) => {
      const where = { id: input.proposalId, organizationId: input.organizationId, eventId: input.eventId, revision: input.revision, digest: input.digest, expiresAt: { gt: now } }
      const row = await tx.mcpChangeProposal.findFirst({ where, select: { id: true, operations: true, baseline: true, clientName: true } })
      if (!row) throw new ProposalApplyError(409, PROPOSAL_GONE)
      const consumed = await tx.mcpChangeProposal.deleteMany({ where })
      if (consumed.count !== 1) throw new ProposalApplyError(409, PROPOSAL_GONE)

      if (input.eventId !== null && !(await lockEventSectors(tx, input.eventId, input.organizationId))) throw new ProposalApplyError(404, "Événement introuvable")
      const operations = row.operations as ProposalOperation[]
      const edited = [...new Set(operations.flatMap((o) => (o.op === "update_shift" ? [o.shiftId] : [])))].sort(compareCodeUnits)
      if (edited.length > 0) await lockShifts(tx, edited)

      const checked = await checkProposal(tx, input.organizationId, input.eventId, operations, now)
      if (!checked.ok) throw new ProposalApplyError(409, PROPOSAL_MOVED, checked.problems.map((p) => p.message))
      if (!sameBaseline(checked.baseline, row.baseline)) throw new ProposalApplyError(409, PROPOSAL_MOVED)

      let eventId = input.eventId
      const first = checked.operations[0]
      const logs: Logged[] = []
      if (eventId === null) {
        if (first.op !== "create_event") throw new ProposalApplyError(409, PROPOSAL_MOVED)
        const org: { timeZone: string | null } | null = await tx.organization.findUnique({ where: { id: input.organizationId }, select: { timeZone: true } })
        const made = await createEventRecord(tx, input.organizationId, newEventData(first, orgTimeZone(org)))
        if (!made.ok) throw new ProposalApplyError(409, made.error)
        eventId = made.event.id
        logs.push({ action: "event.created", entityType: "Event", entityId: eventId, changes: { title: { from: null, to: made.event.title } } })
      }

      const payloads: NotificationPayload[] = []
      const refs = new Map<string, string>()
      let created = 0, editedCount = 0, sectors = 0, questions = 0
      // Questions (lot 5c): appended after the event's active ones, follow-ups moved after their parent at the end.
      const parents = new Map<string, { id: string; label: string; type: string; options: string[] }>()
      let position = checked.operations.some((o) => o.op === "create_question") ? await tx.eventQuestion.count({ where: { eventId, archivedAt: null } }) : 0
      let followUps = false
      for (const o of checked.operations) {
        if (o.op === "create_event") continue
        if (o.op === "create_question") {
          const parsed = parsedQuestion(o)
          if (!parsed.ok) throw new ProposalApplyError(409, PROPOSAL_MOVED, [parsed.message])
          const q = parsed.question
          let parent: { id: string; label: string; type: string; options: string[] } | null = null
          if (q.parentId) {
            parent = parents.get(q.parentId) ?? (await tx.eventQuestion.findFirst({ where: { id: q.parentId, eventId, archivedAt: null }, select: { id: true, label: true, type: true, options: true } }))
            if (!parent) throw new ProposalApplyError(409, PROPOSAL_MOVED)
          }
          const data = {
            ...q,
            parentId: parent?.id ?? null,
            showIfValues: parent ? normalisedShowIf(parent, q.showIfValues ?? []) : [],
            // A follow-up has no scope of its own: it follows its parent's (src/lib/question-scope.ts).
            ...(parent ? { displayScope: SCOPE_EVENT, displayRoleNames: [] } : {}),
          }
          const row = await tx.eventQuestion.create({ data: { eventId, position: position++, ...data }, select: { id: true, label: true, type: true, options: true, roleName: true, showIfValues: true, displayScope: true, displayRoleNames: true } })
          if (o.ref) parents.set(questionRefId(o.ref), row)
          if (parent) followUps = true
          logs.push({
            action: "question.created", entityType: "EventQuestion", entityId: row.id,
            changes: {
              label: { from: null, to: row.label },
              ...(row.roleName ? { roleName: { from: null, to: row.roleName } } : {}),
              ...(row.displayScope !== SCOPE_EVENT ? { displayScope: { from: null, to: scopeLogText(row) } } : {}),
              ...(parent ? { condition: { from: null, to: conditionText(row.showIfValues, parent.label) } } : {}),
            },
          })
          questions++
          continue
        }
        if (o.op === "create_sector") {
          const result = await createSectorInTx(tx, input.organizationId, eventId, o.name.replace(/\s+/g, " ").trim())
          if (!result.ok) throw new ProposalApplyError(409, result.error)
          refs.set(o.ref, result.value.sector.id)
          logs.push({ action: "sector.created", entityType: "Sector", entityId: result.value.sector.id, changes: { name: { from: null, to: result.value.sector.name } } })
          if (result.value.adopted) logs.push({ action: "event.sectors_adopted", entityType: "Event", entityId: eventId })
          sectors++
        } else if (o.op === "rename_sector") {
          const result = await updateSectorInTx(tx, input.organizationId, eventId, o.sectorId, { name: o.name.replace(/\s+/g, " ").trim() }, input.actor)
          if (!result.ok) throw new ProposalApplyError(409, result.error)
          const change = result.value.change
          if (change.kind === "renamed") logs.push({ action: "sector.updated", entityType: "Sector", entityId: o.sectorId, changes: { name: { from: change.from, to: change.to } } })
          sectors++
        } else if (o.op === "create_shift") {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `op` is not a shift field
          const { op, sectorRef, sectorId, ...fields } = o
          const sector = sectorRef ? refs.get(sectorRef) : sectorId
          const data = shiftCreateSchema.parse({ ...fields, eventId, ...(sector ? { sectorId: sector } : {}) })
          const result = await createShiftRecord(tx, input.organizationId, data)
          if (!result.ok) throw new ProposalApplyError(409, result.error)
          logs.push({ action: "shift.created", entityType: "Shift", entityId: result.shift.id, changes: createdShiftChanges(data, result.sectorName) })
          created++
        } else {
          const before = await tx.shift.findFirst({ where: { id: o.shiftId, eventId }, include: SHIFT_BEFORE_UPDATE_INCLUDE }) as ShiftBeforeUpdate | null
          if (!before) throw new ProposalApplyError(409, PROPOSAL_MOVED)
          const problem = await shiftUpdateProblem(tx, before, o.set)
          if (problem) throw new ProposalApplyError(409, problem.error)
          const result = await updateShiftInTx(tx, before, o.set, { actor: input.actor, notify: input.notify })
          payloads.push(...result.payloads)
          if (result.changes) logs.push({ action: "shift.updated", entityType: "Shift", entityId: o.shiftId, changes: result.changes })
          editedCount++
        }
      }
      if (followUps) await normalisePositionsInTx(tx, eventId)
      const outboxIds = await enqueueNotifications(payloads, tx, { organizationId: input.organizationId })
      return { eventId, logs, outboxIds, created, edited: editedCount, sectors, questions, notified: payloads.length, clientName: row.clientName }
    })
  } catch (e) {
    // Two sectors of one name written at once: the database's case-insensitive index refuses one.
    if (isUniqueViolation(e)) throw new ProposalApplyError(409, say("sector.nameTaken"))
    throw e
  }

  for (const { action, ...l } of outcome.logs) {
    await logEvent({ eventId: outcome.eventId, actor: input.actor, action: action satisfies "event.created" | "sector.created" | "sector.updated" | "shift.created" | "shift.updated" | "event.sectors_adopted" | "question.created", ...l })
  }
  await logEvent({
    eventId: outcome.eventId, actor: input.actor, action: "proposal.applied", entityType: "McpChangeProposal", entityId: input.proposalId,
    changes: { assistant: { from: null, to: outcome.clientName }, ...(input.eventId === null ? { event: { from: null, to: "créé" } } : {}), created: { from: null, to: outcome.created }, edited: { from: null, to: outcome.edited }, sectors: { from: null, to: outcome.sectors }, ...(outcome.questions ? { questions: { from: null, to: outcome.questions } } : {}) },
  })
  deliverAfterResponse(outcome.outboxIds)
  return { eventId: outcome.eventId, eventCreated: input.eventId === null, created: outcome.created, edited: outcome.edited, sectors: outcome.sectors, questions: outcome.questions, notified: outcome.notified }
}

/** Deletes a proposal without changing anything; false when it is no longer there. */
export async function rejectProposal(db: Db, input: { organizationId: string; eventId: string | null; proposalId: string; actor: LogActor }): Promise<boolean> {
  const { count } = await db.mcpChangeProposal.deleteMany({ where: { id: input.proposalId, eventId: input.eventId, organizationId: input.organizationId } })
  if (count !== 1) return false
  // A new event never created has no journal: nothing to write.
  if (input.eventId === null) return true
  await logEvent({ eventId: input.eventId, actor: input.actor, action: "proposal.rejected", entityType: "McpChangeProposal", entityId: input.proposalId })
  return true
}

