// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { logEvent } from "@/lib/event-log"
import { RETENTION_DAYS } from "@/lib/retention"
import { MCP_LIMITS, mayProposeChanges } from "@/lib/mcp-rate-limits"
import { McpToolError } from "@/lib/mcp-organiser-tools"
import { checkProposal, operationsDigest, type ProposalPreview, type ProposalProblem } from "@/lib/mcp-change-proposals"

/**
 * The MCP side of proposed event changes (#1742, lot 5a): store a proposal, or revise one this grant
 * proposed and the organiser has not applied yet. Nothing in the event changes here; the organiser
 * applies the proposal in the application (mcp-change-apply.ts).
 */

export const MCP_PROPOSAL_TTL_DAYS = RETENTION_DAYS.mcpChangeProposal

export type ProposeAuth = { grantId: string; organizationId: string; adminUserId: string; clientId: string }
/** `eventId` null: a new event, created by the proposal's `create_event` (lot 5b). */
export type ProposeInput = { eventId: string | null; operations: unknown; proposalId?: string }
export type ProposeResult =
  | { applied: false; problems: ProposalProblem[] }
  | { applied: false; proposalId: string; revision: number; expiresAt: Date; preview: ProposalPreview; eventTitle: string }

/**
 * Checks the hourly limit of the grant first (refuses when its store fails), then the operations
 * against the event as it is. With problems, nothing is stored and they are returned, one per
 * operation. Otherwise the proposal is stored (under a lock per organisation, at most
 * MCP_LIMITS.proposalsPendingPerOrganisation waiting), or, with `proposalId`, the same grant's
 * pending proposal of this event is replaced and its revision goes up by one.
 */
export async function proposeEventChanges(auth: ProposeAuth, input: ProposeInput, now = new Date()): Promise<ProposeResult> {
  const limit = await mayProposeChanges(auth.grantId)
  if (!limit.ok) throw new McpToolError(`Trop de propositions (${MCP_LIMITS.proposalsPerGrantPerHour} par heure, révisions comprises). Réessayez plus tard.`)

  const db = getOrgClient(auth.organizationId)
  const checked = await checkProposal(db, auth.organizationId, input.eventId, input.operations, now)
  if (!checked.ok) return { applied: false, problems: checked.problems }

  const { operations, baseline, preview } = checked
  // The event's name in the answer (staging trial of 17 December 2026): the proposed one for a new event.
  const eventTitle = input.eventId === null
    ? (preview.eventCreated?.title ?? "Nouvel événement")
    : ((await db.event.findFirst({ where: { id: input.eventId }, select: { title: true } }))?.title ?? "Événement")
  const digest = operationsDigest(operations)
  const expiresAt = new Date(now.getTime() + MCP_PROPOSAL_TTL_DAYS * 24 * 3600 * 1000)
  const json = (v: unknown) => v as Prisma.InputJsonValue

  if (input.proposalId) {
    // Only the grant that proposed it, only while it waits: an applied, rejected or expired
    // proposal, or another assistant's, is not found.
    const updated = await prisma.mcpChangeProposal.updateManyAndReturn({
      where: { id: input.proposalId, organizationId: auth.organizationId, eventId: input.eventId, grantId: auth.grantId, expiresAt: { gt: now } },
      data: { operations: json(operations), baseline: json(baseline), preview: json(preview), digest, expiresAt, revision: { increment: 1 } },
      select: { id: true, revision: true },
    })
    if (updated.length !== 1) throw new McpToolError("Proposition introuvable : elle a peut-être déjà été appliquée, rejetée ou a expiré. Faites-en une nouvelle sans proposalId.")
    return { applied: false, proposalId: updated[0].id, revision: updated[0].revision, expiresAt, preview, eventTitle }
  }

  const grant = await prisma.mcpGrant.findUnique({ where: { id: auth.grantId }, select: { clientName: true } })
  const created = await prisma.$transaction(async (tx) => {
    // Parallel calls of one organisation cannot all pass a count made before any is written.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mcp_proposal:${auth.organizationId}`}))`
    const pending = await tx.mcpChangeProposal.count({ where: { organizationId: auth.organizationId, expiresAt: { gt: now } } })
    if (pending >= MCP_LIMITS.proposalsPendingPerOrganisation) return null
    return tx.mcpChangeProposal.create({
      data: { organizationId: auth.organizationId, eventId: input.eventId, grantId: auth.grantId, clientName: grant?.clientName ?? auth.clientId, operations: json(operations), baseline: json(baseline), preview: json(preview), digest, expiresAt },
      select: { id: true, revision: true },
    })
  })
  if (!created) throw new McpToolError(`Déjà ${MCP_LIMITS.proposalsPendingPerOrganisation} propositions attendent une relecture dans votre organisation : l'organisateur doit d'abord en appliquer ou en rejeter.`)

  // A new event has no journal yet: the access log of the connector keeps the call.
  if (input.eventId !== null) await logEvent({ eventId: input.eventId, actor: { type: "admin", id: auth.adminUserId }, action: "proposal.prepared", entityType: "McpChangeProposal", entityId: created.id })
  return { applied: false, proposalId: created.id, revision: created.revision, expiresAt, preview, eventTitle }
}

/**
 * This assistant's pending proposals (staging trial of 17 December 2026): a new conversation could
 * not revise a proposal, since revising sends the whole list again and nothing read it back. Only
 * the grant's own, not expired: the ones `proposalId` may revise. Never another assistant's, never
 * another organisation's. `eventId` narrows to one event; a proposed new event has none.
 */
export async function listOwnProposals(auth: ProposeAuth, input: { eventId?: string }, now = new Date()) {
  const rows = await prisma.mcpChangeProposal.findMany({
    where: { organizationId: auth.organizationId, grantId: auth.grantId, expiresAt: { gt: now }, ...(input.eventId ? { eventId: input.eventId } : {}) },
    orderBy: { createdAt: "desc" },
    take: MCP_LIMITS.proposalsPendingPerOrganisation,
    select: { id: true, eventId: true, revision: true, preview: true, createdAt: true, expiresAt: true, event: { select: { title: true } } },
  })
  return rows.map((r) => ({
    proposalId: r.id,
    eventId: r.eventId,
    eventTitle: proposalEventTitle(r),
    revision: r.revision,
    preview: r.preview as ProposalPreview,
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
  }))
}

/** One pending proposal of this assistant, with its operations as stored: to revise it, send them back changed. */
export async function getOwnProposal(auth: ProposeAuth, proposalId: string, now = new Date()) {
  const r = await prisma.mcpChangeProposal.findFirst({
    where: { id: proposalId, organizationId: auth.organizationId, grantId: auth.grantId, expiresAt: { gt: now } },
    select: { id: true, eventId: true, revision: true, operations: true, preview: true, createdAt: true, expiresAt: true, event: { select: { title: true } } },
  })
  if (!r) throw new McpToolError("Proposition introuvable : elle a peut-être déjà été appliquée, rejetée ou a expiré, ou un autre assistant l'a faite (voir list_proposals).")
  return {
    proposalId: r.id,
    eventId: r.eventId,
    eventTitle: proposalEventTitle(r),
    revision: r.revision,
    operations: r.operations as unknown[],
    preview: r.preview as ProposalPreview,
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
  }
}

/** The event's name, or the one a new-event proposal gives it. */
function proposalEventTitle(r: { eventId: string | null; preview: unknown; event: { title: string } | null }): string {
  if (r.event) return r.event.title
  return (r.preview as ProposalPreview | null)?.eventCreated?.title ?? "Nouvel événement"
}
