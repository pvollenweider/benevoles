// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "./prisma"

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
 * finds this row and deletes it, or is seen here. « closed » when the agreement can't be taken.
 */
export async function joinReplacementPool({ eventId, volunteerId }: Who): Promise<"joined" | "already" | "closed"> {
  return prisma.$transaction(async (tx) => {
    const open = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Event" WHERE "id" = ${eventId} AND "replacementCallsEnabled" AND "personalDataAnonymizedAt" IS NULL FOR SHARE`
    if (open.length === 0) return "closed"
    const live = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Volunteer" WHERE "id" = ${volunteerId} AND "erasedAt" IS NULL AND "mergedIntoId" IS NULL FOR UPDATE`
    if (live.length === 0) return "closed"
    const { count } = await tx.replacementPoolMember.createMany({ data: [{ eventId, volunteerId }], skipDuplicates: true })
    if (count === 0) return "already"
    await tx.eventLog.create({ data: { ...logEntry({ eventId, volunteerId }), action: "replacement_pool.joined" } })
    return "joined"
  })
}

/** Takes the agreement back. Always possible, whatever the event's setting. True when there was one. */
export async function leaveReplacementPool(who: Who): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${who.eventId} FOR SHARE`
    const { count } = await tx.replacementPoolMember.deleteMany({ where: who })
    if (count > 0) await tx.eventLog.create({ data: { ...logEntry(who), action: "replacement_pool.left" } })
    return count > 0
  })
}

function logEntry({ eventId, volunteerId }: Who) {
  return { eventId, actorType: "volunteer", actorId: volunteerId, entityType: "Event", entityId: eventId }
}
