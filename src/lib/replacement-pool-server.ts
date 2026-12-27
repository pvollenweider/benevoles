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
 * Records the agreement. The member's row is locked and read again, so an erasure or a merge running
 * at the same time can't leave a consent on an emptied record. « closed » when it can't be taken.
 */
export async function joinReplacementPool({ eventId, volunteerId }: Who): Promise<"joined" | "already" | "closed"> {
  return prisma.$transaction(async (tx) => {
    const live = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Volunteer" WHERE "id" = ${volunteerId} AND "erasedAt" IS NULL AND "mergedIntoId" IS NULL FOR UPDATE`
    if (live.length === 0) return "closed"
    const event = await tx.event.findUnique({ where: { id: eventId }, select: { replacementCallsEnabled: true, personalDataAnonymizedAt: true } })
    if (!event?.replacementCallsEnabled || event.personalDataAnonymizedAt) return "closed"
    const { count } = await tx.replacementPoolMember.createMany({ data: [{ eventId, volunteerId }], skipDuplicates: true })
    return count > 0 ? "joined" : "already"
  })
}

/** Takes the agreement back. Always possible, whatever the event's setting. True when there was one. */
export async function leaveReplacementPool(who: Who): Promise<boolean> {
  return (await prisma.replacementPoolMember.deleteMany({ where: who })).count > 0
}
