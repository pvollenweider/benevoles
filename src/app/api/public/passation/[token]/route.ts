// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { resolveOrgSlug } from "@/lib/resolve-org"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { hashToken } from "@/lib/token-hash"
import { isTokenShaped } from "@/lib/token-path"
import { acceptHandover, loadHandoverOffer, previewHandover, refuseHandover } from "@/lib/series-handover-server"
import { HANDOVER_NAME_MAX, HANDOVER_PHONE_MAX } from "@/lib/series-handover-profile"

/**
 * The link of a series handover (#1923, lot 5d-3): GET reads the offer, writing nothing (an email
 * scanner opening the link changes nothing); POST previews, accepts or refuses, with a JSON body.
 * Looked up by the secret's hash only. Failed lookups count per IP in their own family, valid use
 * per link. Private, never cached. The page never receives a personal token.
 */

const NO_STORE = { "Cache-Control": "private, no-store" }
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })
const tooMany = () => json({ error: "Trop de tentatives. Attends quelques minutes, puis réessaie." }, 429)
const notFound = () => json({ kind: "gone" }, 404)

const profileSchema = z.object({
  firstName: z.string().max(HANDOVER_NAME_MAX * 2).optional(),
  lastName: z.string().max(HANDOVER_NAME_MAX * 2).optional(),
  phone: z.string().max(HANDOVER_PHONE_MAX * 2).optional(),
  birthDate: z.string().max(20).optional(),
  answers: z.record(z.string().max(64), z.union([z.string().max(1000), z.array(z.string().max(200)).max(50), z.number(), z.boolean(), z.null()])).optional(),
  conventionAccepted: z.boolean().optional(),
}).strict()

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("preview"), profile: profileSchema.optional() }),
  z.object({ action: z.literal("accept"), termsHash: z.string().min(1).max(128), profile: profileSchema.optional() }),
  z.object({ action: z.literal("refuse") }),
])

async function open(req: Request, token: string, use: "handoverOffer" | "handoverAction"): Promise<{ response: NextResponse } | { response?: undefined }> {
  if (await tokenLookupsBlocked(req, undefined, "handover")) return { response: tooMany() }
  const found = isTokenShaped(token)
    ? await prisma.seriesHandover.findUnique({ where: { tokenHash: hashToken(token) }, select: { event: { select: { organizationId: true } } } })
    : null
  // The link is on the main site; on an organisation's site, only that organisation's.
  const orgSlug = (await headers()).get("x-org-slug")
  const site = orgSlug ? (await resolveOrgSlug(orgSlug))?.org ?? null : null
  if (!found || (orgSlug && (!site || site.id !== found.event.organizationId))) {
    await recordTokenMiss(req, undefined, "handover")
    return { response: notFound() }
  }
  if (!(await tokenUseAllowed(token, use))) return { response: tooMany() }
  return {}
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const { response } = await open(req, token, "handoverOffer")
  if (response) return response
  return json(await loadHandoverOffer({ token, now: new Date() }))
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const { response } = await open(req, token, "handoverAction")
  if (response) return response
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: "Quelque chose n'a pas marché. Recharge la page, puis réessaie." }, 400)
  const now = new Date()
  const body = parsed.data
  if (body.action === "refuse") return json({ kind: (await refuseHandover({ token, now })) ? "refused_by_you" : "gone" })
  if (body.action === "preview") return json(await previewHandover({ token, profile: body.profile ?? null, now }))
  return json(await acceptHandover({ token, termsHash: body.termsHash, profile: body.profile ?? null, now }))
}
