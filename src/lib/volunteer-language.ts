// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { DEFAULT_LOCALE, OFFERED_LANGUAGES } from "@/i18n/locales"
import { offeredLanguages } from "@/i18n/offered-languages"
import { orgUnavailableResponse } from "./org-lifecycle-response"
import { orgLinksOpen } from "./org-lifecycle"
import { prisma } from "./prisma"
import { refused, refusedResponse } from "./route-replies"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "./token-rate-limit"

const Body = z.object({ language: z.enum([DEFAULT_LOCALE, ...OFFERED_LANGUAGES]) })
type Owner = { volunteerId: string; organizationId: string; organization: Parameters<typeof orgLinksOpen>[0] }

/**
 * The language a volunteer chooses on their personal page (#1981), kept for their next emails. The
 * two personal links share it: `find` gives the person a link belongs to, and nobody else's row is
 * ever written.
 */
export async function keepVolunteerLanguage(req: Request, token: string, find: (token: string) => Promise<Owner | null>): Promise<Response> {
  if (await tokenLookupsBlocked(req)) return refusedResponse("tooManyHour", 429)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json(refused("invalid"), { status: 400 })
  const owner = await find(token)
  if (!owner) {
    await recordTokenMiss(req)
    return refusedResponse("linkGone", 404)
  }
  if (!orgLinksOpen(owner.organization)) return orgUnavailableResponse()
  if (!(await tokenUseAllowed(token, "language"))) return refusedResponse("tooManyHour", 429)
  const { language } = parsed.data
  if (language !== DEFAULT_LOCALE && !offeredLanguages({ id: owner.organizationId }).includes(language)) return NextResponse.json(refused("invalid"), { status: 400 })
  await prisma.volunteer.updateMany({ where: { id: owner.volunteerId, organizationId: owner.organizationId }, data: { language } })
  return NextResponse.json({ language })
}
