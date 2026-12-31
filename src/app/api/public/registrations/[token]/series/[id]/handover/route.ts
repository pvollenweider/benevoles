// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { proposeHandover, withdrawHandover } from "@/lib/series-handover-server"
import { queueHandoverOffer } from "@/lib/series-handover-mail"
import { json, notFound, seriesHolder, tooManyAttempts } from "../../holder"
import { refused } from "@/lib/route-replies"

/** Why a proposal is refused (`proposeHandover`), in words. */
const PROPOSE_REPLIES = {
  invalid_email: "handoverEmail",
  own_address: "handoverOwnAddress",
  exists: "handoverExists",
  nothing_ahead: "handoverNothingAhead",
  too_many: "handoverTooMany",
} as const

/**
 * Handover of a series from the personal page (#1923, lot 5d): POST proposes it to an address,
 * DELETE takes back the live proposal. Only the link holder's own series on this event. The
 * answer never says whether the address is a member's. Private, never cached.
 */
async function holderOf(req: Request, token: string) {
  if (await tokenLookupsBlocked(req)) return { error: tooManyAttempts() }
  const h = await seriesHolder(token)
  if (!h || h.volunteer.erasedAt || h.volunteer.mergedIntoId) {
    await recordTokenMiss(req)
    return { error: notFound() }
  }
  if (!orgLinksOpen(h.event.organization)) return { error: orgUnavailableResponse() }
  return { h }
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params
  const { h, error } = await holderOf(req, token)
  if (!h) return error
  // Each proposal emails an address the holder typed: few per hour.
  if (!(await tokenUseAllowed(token, "handover"))) return tooManyAttempts()
  const body = await req.json().catch(() => null)
  const email = typeof body?.email === "string" ? body.email.slice(0, 300) : ""

  const now = new Date()
  const out = await proposeHandover({ volunteerId: h.volunteerId, eventId: h.eventId, seriesId: id.slice(0, 64), email, now })
  if (out.kind === "not_found") return json(refused("seriesStopped"), 404)
  if (out.kind !== "proposed") return json(refused(PROPOSE_REPLIES[out.kind], { code: out.kind }), out.kind === "exists" ? 409 : out.kind === "too_many" ? 429 : 422)
  const queued = await queueHandoverOffer({ handoverId: out.id, token: out.token, now })
  return json({ handover: { id: out.id, recipientEmail: out.recipientEmail, status: "open", expiresAt: out.expiresAt.toISOString() }, emailQueued: queued })
}

export async function DELETE(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token } = await params
  const { h, error } = await holderOf(req, token)
  if (!h) return error
  if (!(await tokenUseAllowed(token, "series"))) return tooManyAttempts()
  const handoverId = new URL(req.url).searchParams.get("handover")?.slice(0, 64) ?? ""
  const done = await withdrawHandover({ volunteerId: h.volunteerId, eventId: h.eventId, handoverId, now: new Date() })
  if (!done) return json(refused("handoverGone"), 404)
  return json({ withdrawn: true })
}
