// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "./prisma"
import { LIVE_STATUSES } from "./registration-capacity"
import { registrationToken } from "./token-vault"

/**
 * The pool of people who can stand in on an event (#1927): « Je peux dépanner ». The row is the
 * person's consent, written from their personal link only; an organiser never enrols anyone.
 */

type Who = { eventId: string; volunteerId: string }

export async function inReplacementPool(who: Who): Promise<boolean> {
  return (await prisma.replacementPoolMember.count({ where: who })) > 0
}

/**
 * Records the agreement and notes it in the event's log. The event's row then the member's are
 * locked and read again: an anonymisation, an erasure or a merge running at the same time either
 * finds this row and deletes it, or is seen here. So is a link replaced meanwhile (the address was
 * corrected): an old link never agrees for a new address. « closed » when it can't be taken.
 */
export async function joinReplacementPool({ eventId, volunteerId, token }: Who & { token: string }): Promise<"joined" | "already" | "closed"> {
  return prisma.$transaction(async (tx) => {
    const open = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Event" WHERE "id" = ${eventId} AND "kind" = 'benevolat' AND "replacementCallsEnabled" AND "personalDataAnonymizedAt" IS NULL FOR SHARE`
    if (open.length === 0) return "closed"
    const live = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Volunteer" WHERE "id" = ${volunteerId} AND "erasedAt" IS NULL AND "mergedIntoId" IS NULL FOR UPDATE`
    if (live.length === 0) return "closed"
    if (await tx.registration.count({ where: { ...registrationToken.where(token), eventId, volunteerId, status: { in: [...LIVE_STATUSES] } } }) === 0) return "closed"
    const { count } = await tx.replacementPoolMember.createMany({ data: [{ eventId, volunteerId }], skipDuplicates: true })
    if (count === 0) return "already"
    await tx.eventLog.create({ data: { ...logEntry({ eventId, volunteerId }), action: "replacement_pool.joined" } })
    return "joined"
  })
}

/**
 * Takes the agreement back. Always possible, whatever the event's setting. True when there was one.
 * With `callId`, only the agreement that call's link came from: never one given again since.
 */
export async function leaveReplacementPool({ callId, ...who }: Who & { callId?: string }): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${who.eventId} FOR SHARE`
    if (callId) {
      // The agreement's row then the link's, as taking a place does: a link being ended at the same
      // time (regeneration) is waited for, and no longer counts.
      const [member] = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ReplacementPoolMember" WHERE "eventId" = ${who.eventId} AND "volunteerId" = ${who.volunteerId} FOR UPDATE`
      const [call] = member ? await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ReplacementCallLink" WHERE "id" = ${callId} AND "poolMemberId" = ${member.id} FOR SHARE` : []
      if (!call) return false
    }
    const { count } = await tx.replacementPoolMember.deleteMany({ where: who })
    if (count > 0) await tx.eventLog.create({ data: { ...logEntry(who), action: "replacement_pool.left" } })
    return count > 0
  })
}

function logEntry({ eventId, volunteerId }: Who) {
  return { eventId, actorType: "volunteer", actorId: volunteerId, entityType: "Event", entityId: eventId }
}
