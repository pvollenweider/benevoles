// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { RETENTION_DAYS } from "@/lib/retention"
import { getOrgClient } from "@/lib/prisma-org"
import { logEvent } from "@/lib/event-log"
import { sendProblems } from "@/lib/message-template"
import { MCP_LIMITS, mayDraftMessage } from "@/lib/mcp-rate-limits"
import { McpToolError } from "@/lib/mcp-organiser-tools"
import { sectorAudienceAvailable } from "@/lib/targeted-message-build"
import { MESSAGE_BODY_MAX, MESSAGE_SUBJECT_MAX, audienceSchema, type Audience } from "@/lib/targeted-message"
import { messageVariableTexts } from "@/lib/message-variables-answer"

/**
 * Message drafts written by an MCP assistant (#1742, lot 4). The assistant never sends: it stores a
 * subject, a text and an audience selector; the organiser opens the draft in the event's « Message »
 * page, changes what they want, and sends or schedules it there, where the recipients are computed
 * from the audience they confirm (threat T2). Design in docs/mcp/cadrage.md, « Lot 4 ».
 */

export const MCP_DRAFT_TTL_DAYS = RETENTION_DAYS.mcpMessageDraft

/** Control characters (line breaks included) have no place in an email subject. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

export type McpDraftInput = { eventId: string; audience: unknown; subject: string; message: string }
export type McpDraftAuth = { grantId: string; organizationId: string; adminUserId: string; clientId: string }

/** The checks the send route makes, done when the draft is written so the organiser gets a draft that can go. */
export function draftInputProblems(input: { audience: unknown; subject: string; message: string }): { audience: Audience; subject: string; message: string } | string {
  const audience = audienceSchema.safeParse(input.audience)
  if (!audience.success) return "Audience inconnue : event, role (roleName), shift (shiftId), sector (sectorId), waitlist ou invited_without_shift."
  const subject = input.subject.trim()
  const message = input.message.trim()
  if (!subject || subject.length > MESSAGE_SUBJECT_MAX) return `L'objet est obligatoire, ${MESSAGE_SUBJECT_MAX} caractères au plus.`
  if (CONTROL.test(subject)) return "L'objet tient sur une ligne, sans caractère de contrôle."
  if (!message || message.length > MESSAGE_BODY_MAX) return `Le message est obligatoire, ${MESSAGE_BODY_MAX} caractères au plus.`
  const problems = sendProblems(messageVariableTexts("benevolat"), `${subject}\n${message}`, audience.data.kind)
  if (problems.length > 0) return problems.join(" ")
  return { audience: audience.data, subject, message }
}

/**
 * Stores a draft for the organiser, or throws McpToolError with the reason. Checks, in order: the
 * hourly limit of the grant (refuses when its store fails), the input, the event and the shift,
 * role or sector named by the audience, all within the organisation; then, under a lock per
 * organisation, the number of drafts waiting for review.
 */
export async function createMcpDraft(auth: McpDraftAuth, input: McpDraftInput, now = new Date()): Promise<{ draftId: string; expiresAt: Date; eventTitle: string }> {
  const limit = await mayDraftMessage(auth.grantId)
  if (!limit.ok) throw new McpToolError(`Trop de brouillons préparés (${MCP_LIMITS.draftsPerGrantPerHour} par heure). Réessayez plus tard.`)

  const checked = draftInputProblems(input)
  if (typeof checked === "string") throw new McpToolError(checked)
  const { audience, subject, message } = checked

  const db = getOrgClient(auth.organizationId)
  const event = await db.event.findFirst({ where: { id: input.eventId }, select: { id: true, title: true, personalDataAnonymizedAt: true } })
  if (!event) throw new McpToolError("Événement introuvable dans votre organisation.")
  if (event.personalDataAnonymizedAt) throw new McpToolError("Cet événement est anonymisé : plus aucun message ne peut y être envoyé.")
  if (audience.kind === "shift" && !(await db.shift.findFirst({ where: { id: audience.shiftId, eventId: event.id }, select: { id: true } }))) {
    throw new McpToolError("Créneau introuvable dans cet événement (voir list_shifts).")
  }
  if (audience.kind === "role" && !(await db.shift.findFirst({ where: { eventId: event.id, roleName: audience.roleName }, select: { id: true } }))) {
    throw new McpToolError("Aucun créneau de cet événement n'a ce poste (voir list_shifts).")
  }
  if (audience.kind === "sector" && !(await sectorAudienceAvailable(db, event.id, audience.sectorId))) {
    throw new McpToolError("Secteur introuvable dans cet événement (voir get_staffing).")
  }

  const grant = await prisma.mcpGrant.findUnique({ where: { id: auth.grantId }, select: { clientName: true } })
  const expiresAt = new Date(now.getTime() + MCP_DRAFT_TTL_DAYS * 24 * 3600 * 1000)
  const draft = await prisma.$transaction(async (tx) => {
    // Parallel calls of one organisation cannot all pass a count made before any is written.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mcp_draft:${auth.organizationId}`}))`
    const pending = await tx.mcpMessageDraft.count({ where: { organizationId: auth.organizationId, expiresAt: { gt: now } } })
    if (pending >= MCP_LIMITS.draftsPendingPerOrganisation) return null
    return tx.mcpMessageDraft.create({
      data: { organizationId: auth.organizationId, eventId: event.id, grantId: auth.grantId, clientName: grant?.clientName ?? auth.clientId, subject, message, audience: audience as Prisma.InputJsonValue, expiresAt },
      select: { id: true },
    })
  })
  if (!draft) throw new McpToolError(`Déjà ${MCP_LIMITS.draftsPendingPerOrganisation} brouillons attendent une relecture dans votre organisation : l'organisateur doit d'abord en envoyer ou en supprimer.`)

  await logEvent({ eventId: event.id, actor: { type: "admin", id: auth.adminUserId }, action: "message.draft_prepared", entityType: "McpMessageDraft", entityId: draft.id })
  return { draftId: draft.id, expiresAt, eventTitle: event.title }
}
