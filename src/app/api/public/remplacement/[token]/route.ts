// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { acceptReplacementCall, stopReplacementCalls } from "@/lib/replacement-call-server"
import { resolveOrgSlug } from "@/lib/resolve-org"
import { hashToken } from "@/lib/token-hash"
import { isTokenShaped } from "@/lib/token-path"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"

/**
 * The answer to a replacement call (#1927), from the link emailed to one person for one shift. POST
 * only: opening the link never takes a place. The person and the shift come from the link, never from
 * the body. Private, never cached; same lookup limits as the other personal links.
 */

const NO_STORE = { "Cache-Control": "private, no-store" }
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })
const tooMany = () => json({ error: "Trop de tentatives. Réessaie dans une heure." }, 429)

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept"), conventionHash: z.string().max(128).nullish() }),
  z.object({ action: z.literal("stop") }),
])

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (await tokenLookupsBlocked(req)) return tooMany()
  const link = isTokenShaped(token)
    ? await prisma.replacementCallLink.findUnique({ where: { tokenHash: hashToken(token) }, select: { event: { select: { organizationId: true, organization: { select: ORG_LIFECYCLE_SELECT } } } } })
    : null
  // The link is on the main site; on an organisation's site, only that organisation's.
  const orgSlug = (await headers()).get("x-org-slug")
  const site = orgSlug ? (await resolveOrgSlug(orgSlug))?.org ?? null : null
  if (!link || (orgSlug && site?.id !== link.event.organizationId)) {
    await recordTokenMiss(req)
    return json({ reason: "not_in_pool" }, 404)
  }
  if (!orgLinksOpen(link.event.organization)) return orgUnavailableResponse()
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: "Quelque chose n'a pas marché. Recharge la page, puis réessaie." }, 400)
  // Its own limit: ending the calls never waits on the attempts to take a place.
  if (!(await tokenUseAllowed(token, parsed.data.action === "stop" ? "replacementCallStop" : "replacementCallAccept"))) return tooMany()
  if (parsed.data.action === "stop") {
    return (await stopReplacementCalls(token)) ? json({ stopped: true }) : json({ reason: "not_in_pool" }, 404)
  }
  const outcome = await acceptReplacementCall({ token, conventionHash: parsed.data.conventionHash ?? null, now: new Date() })
  return outcome.ok ? json({ status: outcome.status }) : json({ reason: outcome.reason }, 409)
}
