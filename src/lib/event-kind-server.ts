// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { headers } from "next/headers"
import { eventKindOf, type EventKind } from "./event-kind"
import { LEADER_READ_ROUTE, LEADER_READS_PER_HOUR } from "./leader-scope"
import { prisma } from "./prisma"
import { getClientIp, isRateLimited } from "./rate-limit"
import { resolveOrgSlug } from "./resolve-org"
import { hashToken } from "./token-hash"
import { isTokenShaped } from "./token-path"
import { pageClient } from "./token-page-guard"
import { tokenLookupsBlocked, type TokenFamily } from "./token-rate-limit"

/**
 * The kind of the event behind a page whose data comes from its API (#2049): the server only needs
 * it to choose the texts it sends. Nothing else is read, and an unknown link gets the usual texts.
 */

type Found = { event: { kind: string } } | null

/**
 * A connection that used up its unknown links reads nothing here either. The miss itself is counted
 * by the page's API, once per view, not a second time here (src/lib/token-rate-limit.ts).
 */
async function kindOfLink(token: string, family: TokenFamily, read: (tokenHash: string) => Promise<Found>): Promise<EventKind> {
  if (!isTokenShaped(token) || await tokenLookupsBlocked(await pageClient(), undefined, family)) return eventKindOf(null)
  return eventKindOf((await read(hashToken(token)))?.event.kind)
}

const select = { event: { select: { kind: true } } } as const

/** `/my/<token>` */
export const kindOfPersonalLink = (token: string) =>
  kindOfLink(token, "personal", (editTokenHash) => prisma.registration.findFirst({ where: { editTokenHash }, select }))

/** `/disponibilites/<token>` */
export const kindOfAvailabilityLink = (token: string) =>
  kindOfLink(token, "availability", (tokenHash) => prisma.availabilityRequest.findUnique({ where: { tokenHash }, select }))

/** `/passation/<token>` */
export const kindOfHandoverLink = (token: string) =>
  kindOfLink(token, "handover", (tokenHash) => prisma.seriesHandover.findUnique({ where: { tokenHash }, select }))

/** `/leader/<token>` */
export async function kindOfLeaderLink(token: string): Promise<EventKind> {
  // The page's API counts every read of a leader link; a connection over that limit reads nothing here either.
  if (!isTokenShaped(token) || await isRateLimited(getClientIp(await pageClient()), LEADER_READ_ROUTE, LEADER_READS_PER_HOUR)) return eventKindOf(null)
  return eventKindOf((await prisma.sectorLeader.findUnique({ where: { tokenHash: hashToken(token) }, select }))?.event.kind)
}

/** `/<event>/success`, on its organisation's site. */
export async function kindOfPublicEvent(eventSlug: string): Promise<EventKind> {
  const orgSlug = (await headers()).get("x-org-slug")
  const org = orgSlug ? (await resolveOrgSlug(orgSlug))?.org : null
  if (!org) return eventKindOf(null)
  return eventKindOf((await prisma.event.findFirst({ where: { slug: eventSlug, organizationId: org.id, publicStatus: "published" }, select: { kind: true } }))?.kind)
}
