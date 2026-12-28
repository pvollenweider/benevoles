// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { registrationToken } from "@/lib/token-vault"
import { notFoundResponse, tooManyRequestsResponse, validationError } from "@/lib/api-error"
import { availabilitySchema } from "@/lib/availability"

/**
 * PATCH /api/public/registrations/[token]/availability (#402): the volunteer behind a live
 * personal link sets their general availability. Same token lookup as the personal page.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ token: string }> }) {
  // Failed lookups count per IP, valid use per link (#609).
  if (await tokenLookupsBlocked(req)) return tooManyRequestsResponse()

  const parsed = availabilitySchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })

  const { token } = await params
  const registration = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: "active" },
    select: { volunteerId: true, event: { select: { organization: { select: ORG_LIFECYCLE_SELECT } } } },
  })
  if (!registration) {
    await recordTokenMiss(req)
    return notFoundResponse("Ce lien ne fonctionne plus, ou ton inscription a été annulée.")
  }
  if (!orgLinksOpen(registration.event.organization)) return orgUnavailableResponse()
  if (!(await tokenUseAllowed(token, "availability"))) return tooManyRequestsResponse()

  // Conditional write (#516): a record erased since the lookup above (its links are regenerated,
  // but this request already resolved one) is never written to. Postgres re-checks the condition
  // on the row once the erasure's lock is released, so the two can't interleave.
  const { count } = await prisma.volunteer.updateMany({ where: { id: registration.volunteerId, erasedAt: null }, data: parsed.data })
  if (count === 0) return notFoundResponse("Ce lien ne fonctionne plus, ou ton inscription a été annulée.")
  const volunteer = await prisma.volunteer.findUniqueOrThrow({
    where: { id: registration.volunteerId },
    select: { availabilityPeriods: true, availabilityNote: true },
  })
  return NextResponse.json(volunteer)
}
