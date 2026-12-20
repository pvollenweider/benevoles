// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { LIVE_STATUSES } from "./registration-capacity"

/**
 * What an organiser's correction of a member's email address does to the member's links (pure
 * rules; the transaction is src/lib/member-address-revocation.ts).
 *
 * Personal links (one per registration, the calendar address derived from it) and invitation
 * links were emailed to the old address. Once the organiser says that address is not the
 * member's, whoever reads that inbox must lose access: every one of those links gets a new token.
 * The member then receives at the new address what they need to carry on: their personal link
 * for each upcoming event where they hold a place, and each invitation still waiting for an
 * answer. Nothing queued for the old address is redirected: it is cancelled.
 *
 * Adding an address to a member who had none renews nothing: no link was ever emailed.
 */

const norm = (email: string | null | undefined) => (email ?? "").trim().toLowerCase()

/** True when the member had an address and it is replaced by another one or removed. */
export function addressCorrected(before: string | null | undefined, after: string | null | undefined): boolean {
  return norm(before) !== "" && norm(before) !== norm(after)
}

/** A registration of the member, as read for the renewal. */
export type RenewedRegistration = { id: string; eventId: string; status: string; createdAt: Date; eventEndDate: Date }
/** An invitation of the member, as read for the renewal. */
export type RenewedInvite = { id: string; eventId: string; usedAt: Date | null; declinedAt: Date | null; eventEndDate: Date }

/** Same horizon as « J'ai perdu mon lien » (src/app/api/public/registrations/link/route.ts). */
export const UPCOMING_GRACE_MS = 24 * 60 * 60 * 1000

const LIVE = new Set<string>(LIVE_STATUSES)

/**
 * Which new links go to the new address: one personal link per upcoming event where the member
 * still holds a live registration (the newest one; they all open the same page), and every
 * invitation not answered yet, for an upcoming event where they hold no live registration (their
 * personal link already covers that event). Empty when the member has no address any more or is
 * deactivated for the invitations, which only go to active members.
 */
export function linksToResend(
  input: { newEmail: string | null | undefined; active: boolean; registrations: RenewedRegistration[]; invites: RenewedInvite[] },
  now: Date,
): { registrationIds: string[]; inviteIds: string[] } {
  if (!norm(input.newEmail)) return { registrationIds: [], inviteIds: [] }
  const horizon = now.getTime() - UPCOMING_GRACE_MS
  const newestByEvent = new Map<string, RenewedRegistration>()
  for (const r of input.registrations) {
    if (!LIVE.has(r.status) || r.eventEndDate.getTime() < horizon) continue
    const seen = newestByEvent.get(r.eventId)
    if (!seen || r.createdAt.getTime() > seen.createdAt.getTime()) newestByEvent.set(r.eventId, r)
  }
  const inviteIds = !input.active ? [] : input.invites
    .filter((i) => !i.usedAt && !i.declinedAt && i.eventEndDate.getTime() >= horizon && !newestByEvent.has(i.eventId))
    .map((i) => i.id)
  return { registrationIds: [...newestByEvent.values()].map((r) => r.id), inviteIds }
}

/**
 * Whether a queued email belongs to the member whose address is being corrected: tied to the
 * member (`volunteerId`), or, without a member id, carrying one of the member's old links
 * (`hash` is the token hash function, passed in to keep this module free of node:crypto).
 */
export function memberLinkPayload(
  payload: { kind: string; volunteerId?: string | null; data?: Record<string, unknown> },
  volunteerId: string,
  oldLinks: { registrationHashes: Set<string>; inviteHashes: Set<string> },
  hash: (token: string) => string,
): boolean {
  if (payload.volunteerId) return payload.volunteerId === volunteerId
  const data = payload.data ?? {}
  if (typeof data.editToken === "string" && data.editToken && oldLinks.registrationHashes.has(hash(data.editToken))) return true
  if (payload.kind === "member_invite" && typeof data.token === "string" && data.token && oldLinks.inviteHashes.has(hash(data.token))) return true
  return false
}

/** A dated-availability request of the member (#1146), as read for the renewal. */
export type RenewedAvailability = { id: string; hasLink: boolean; collecting: boolean; deadline: Date | null; eventEndDate: Date }

/**
 * Which availability links (#1146) go to the new address: every live link (not revoked) of an
 * upcoming event still collecting, before its deadline. Each live link gets a new secret either
 * way; the others are sent by the organiser when they ask again. Only to an active member.
 */
export function availabilityLinksToResend(input: { newEmail: string | null | undefined; active: boolean; requests: RenewedAvailability[] }, now: Date): string[] {
  if (!norm(input.newEmail) || !input.active) return []
  const horizon = now.getTime() - UPCOMING_GRACE_MS
  return input.requests
    .filter((r) => r.hasLink && r.collecting && r.eventEndDate.getTime() >= horizon && (!r.deadline || r.deadline.getTime() > now.getTime()))
    .map((r) => r.id)
}
