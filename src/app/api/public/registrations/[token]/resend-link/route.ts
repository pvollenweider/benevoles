// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { registrationToken } from "@/lib/token-vault"
import { recordTokenMiss, tokenLookupsBlocked } from "@/lib/token-rate-limit"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { linkTargetInclude, LIVE_STATUSES, sendPersonalLink } from "@/lib/personal-link-send"
import { LINK_RESENT_RESPONSE, LINK_THROTTLED_RESPONSE } from "@/lib/personal-link"

/** From the personal page (#376): email me my link again, so I have it in my inbox. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const rl = await rateLimit(getClientIp(req), "reg-link-resend-ip", 10, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse()
  // The personal links' shared failed-lookup budget (src/lib/token-rate-limit.ts): a client that
  // used it up is refused before the lookup, even with a valid link, so the answer is no oracle.
  if (await tokenLookupsBlocked(req)) return tooManyRequestsResponse("Trop de tentatives. Réessaie dans une heure.")

  const { token } = await params
  const reg = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: { in: [...LIVE_STATUSES] } },
    include: { ...linkTargetInclude, event: { select: { ...linkTargetInclude.event.select, organization: { select: { slug: true, ...ORG_LIFECYCLE_SELECT } } } } },
  })
  if (!reg) {
    await recordTokenMiss(req)
    return notFoundResponse("Inscription introuvable ou déjà annulée.")
  }
  if (!orgLinksOpen(reg.event.organization)) return orgUnavailableResponse()

  const outcome = await sendPersonalLink(reg)
  if (outcome === "no_email") return NextResponse.json({ error: "Aucune adresse email n'est enregistrée pour cette inscription." }, { status: 400 })
  if (outcome === "throttled") return tooManyRequestsResponse(LINK_THROTTLED_RESPONSE)
  return NextResponse.json({ ok: true, message: LINK_RESENT_RESPONSE })
}
