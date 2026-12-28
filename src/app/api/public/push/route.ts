// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { env } from "@/lib/env"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { z } from "zod"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { reportError } from "@/lib/report-error"
import { registrationToken } from "@/lib/token-vault"
import { recordTokenMiss, tokenLookupsBlocked } from "@/lib/token-rate-limit"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { isAllowedPushEndpoint } from "@/lib/push-endpoint"

const schema = z.object({
  editToken: z.string().min(1),
  // The server later POSTs to this address (#1041): https and a public host only.
  endpoint: z.string().refine(isAllowedPushEndpoint),
  auth: z.string().min(1),
  p256dh: z.string().min(1),
})

// Register or refresh a push subscription. Requires the registration's editToken: reminder
// pushes link to /my/<editToken>, so subscribing must prove the caller already holds that link
// — an email alone would let anyone receive another volunteer's management link.
export async function POST(req: Request) {
  const rl = await rateLimit(getClientIp(req), "push-subscribe", 10, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse()
  // The personal links' shared failed-lookup budget (src/lib/token-rate-limit.ts): a client that
  // used it up is refused before the lookup, even with a valid link, so the answer is no oracle.
  if (await tokenLookupsBlocked(req)) return tooManyRequestsResponse("Trop de tentatives. Réessaie dans une heure.")

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Quelque chose n'a pas marché. Recharge la page, puis réessaie." }, { status: 400 })
  }

  const { editToken, endpoint, auth, p256dh } = parsed.data

  // Same rule as GET /api/public/registrations/[token] (#1803): every live registration's link
  // opens the volunteer's page (#374: waiting, offered and requested too), and the page offers the
  // button, so each can subscribe. Reminders still go to places only.
  const registration = await prisma.registration.findFirst({
    where: { ...registrationToken.where(editToken), status: { in: [...LIVE_STATUSES] } },
    select: { volunteerId: true, event: { select: { organization: { select: ORG_LIFECYCLE_SELECT } } } },
  })
  if (!registration) {
    await recordTokenMiss(req)
    return notFoundResponse("Inscription introuvable")
  }
  // No new device while the organisation is closed. Unsubscribing below stays possible: it only
  // removes the volunteer's own subscription and gives nothing back.
  if (!orgLinksOpen(registration.event.organization)) return orgUnavailableResponse()
  const { volunteerId } = registration

  // Under the member's row lock (#516, the lock the erasure takes first): a record erased since
  // the lookup above never gets a device attached to it, and a link renewed since (a corrected
  // address, src/lib/member-address-revocation.ts, takes the same lock) no longer attaches one.
  const attached = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ erasedAt: Date | null }[]>`SELECT "erasedAt" FROM "Volunteer" WHERE id = ${volunteerId} FOR UPDATE`
    if (rows.length === 0 || rows[0].erasedAt) return false
    const stillValid = await tx.registration.findFirst({ where: { ...registrationToken.where(editToken), status: { in: [...LIVE_STATUSES] }, volunteerId }, select: { id: true } })
    if (!stillValid) return false
    await tx.pushSubscription.upsert({
      where: { endpoint_volunteerId: { endpoint, volunteerId } },
      update: { auth, p256dh },
      create: { endpoint, auth, p256dh, volunteerId },
    })
    return true
  })
  if (!attached) return notFoundResponse("Inscription introuvable")

  return NextResponse.json({ ok: true })
}

const unsubscribeSchema = z.object({
  editToken: z.string().min(1),
  endpoint: z.string().url(),
})

// Remove a subscription. Same proof as subscribing (audit): the caller must hold the personal
// link, and only that volunteer's subscription for this endpoint goes — an endpoint alone, if it
// leaked, would let anyone switch off someone's reminders. A cancelled registration's link still
// counts: someone who left may want the reminders to stop.
export async function DELETE(req: Request) {
  const rl = await rateLimit(getClientIp(req), "push-unsubscribe", 10, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse()
  if (await tokenLookupsBlocked(req)) return tooManyRequestsResponse("Trop de tentatives. Réessaie dans une heure.")

  const parsed = unsubscribeSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Quelque chose n'a pas marché. Recharge la page, puis réessaie." }, { status: 400 })
  const { editToken, endpoint } = parsed.data

  const registration = await prisma.registration.findFirst({
    where: registrationToken.where(editToken),
    select: { volunteerId: true },
  })
  if (!registration) {
    await recordTokenMiss(req)
    return notFoundResponse("Inscription introuvable")
  }

  await prisma.pushSubscription
    .deleteMany({ where: { endpoint, volunteerId: registration.volunteerId } })
    .catch(reportError("push.unsubscribe"))

  return NextResponse.json({ ok: true })
}

// Return the VAPID public key (needed by the client to subscribe)
export async function GET() {
  const publicKey = env.VAPID_PUBLIC_KEY ?? null
  return NextResponse.json({ publicKey })
}
