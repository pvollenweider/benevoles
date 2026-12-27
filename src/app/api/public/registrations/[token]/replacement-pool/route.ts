// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { logEvent } from "@/lib/event-log"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { inReplacementPool, joinReplacementPool, leaveReplacementPool } from "@/lib/replacement-pool-server"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed, type TokenUse } from "@/lib/token-rate-limit"
import { registrationToken } from "@/lib/token-vault"

/**
 * « Je peux dépanner » (#1927), from a personal link: GET says whether the person agreed to be
 * written to when a place frees up on this event, PUT agrees, DELETE takes it back. The person and
 * the event come from the link only. Private, never cached; same lookup limits as the page.
 */

const NO_STORE = { "Cache-Control": "private, no-store" }
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })
const tooManyAttempts = () => json({ error: "Trop de tentatives. Réessaie dans une heure." }, 429)

type Ctx = { params: Promise<{ token: string }> }

async function resolve(req: Request, token: string, use: TokenUse) {
  if (await tokenLookupsBlocked(req)) return { response: tooManyAttempts() }
  const row = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: { in: [...LIVE_STATUSES] } },
    select: { volunteerId: true, eventId: true, event: { select: { replacementCallsEnabled: true, personalDataAnonymizedAt: true, organization: { select: ORG_LIFECYCLE_SELECT } } } },
  })
  if (!row) {
    await recordTokenMiss(req)
    return { response: json({ error: "Inscription introuvable ou déjà annulée." }, 404) }
  }
  if (!orgLinksOpen(row.event.organization)) return { response: orgUnavailableResponse() }
  if (!(await tokenUseAllowed(token, use))) return { response: tooManyAttempts() }
  return { who: { eventId: row.eventId, volunteerId: row.volunteerId }, open: row.event.replacementCallsEnabled && !row.event.personalDataAnonymizedAt }
}

export async function GET(req: Request, { params }: Ctx) {
  const r = await resolve(req, (await params).token, "replacementPool")
  if (r.response) return r.response
  return json(r.open ? { available: true, joined: await inReplacementPool(r.who) } : { available: false })
}

export async function PUT(req: Request, { params }: Ctx) {
  const r = await resolve(req, (await params).token, "replacementPoolChange")
  if (r.response) return r.response
  const result = r.open ? await joinReplacementPool(r.who) : "closed"
  if (result === "closed") return json({ error: "Ce choix n'est plus proposé pour cet événement." }, 409)
  if (result === "joined") await logEvent({ ...entry(r.who), action: "replacement_pool.joined" })
  return json({ available: true, joined: true })
}

/** Whatever the event's setting: taking one's agreement back never waits on it. */
export async function DELETE(req: Request, { params }: Ctx) {
  const r = await resolve(req, (await params).token, "replacementPoolChange")
  if (r.response) return r.response
  if (await leaveReplacementPool(r.who)) await logEvent({ ...entry(r.who), action: "replacement_pool.left" })
  return json(r.open ? { available: true, joined: false } : { available: false })
}

function entry(who: { eventId: string; volunteerId: string }) {
  return { eventId: who.eventId, actor: { type: "volunteer" as const, id: who.volunteerId }, entityType: "Event" as const, entityId: who.eventId }
}
