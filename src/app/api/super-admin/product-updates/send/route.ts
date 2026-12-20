// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { requireSuperAdmin } from "@/lib/auth-guard"
import { sendNotification } from "@/lib/notifications"
import { unsubscribeToken } from "@/lib/product-updates"
import { z } from "zod"
import { validationError } from "@/lib/api-error"
import { PRODUCT_UPDATE_RECIPIENT_WHERE } from "@/lib/product-update-recipients"

const schema = z.object({
  subject: z.string().min(1).max(150),
  content: z.string().min(1).max(10000),
})

const BASE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "")

/** An identical communication sent this recently is taken for a double click or a retry (#1894). */
const DUPLICATE_WINDOW_MS = 10 * 60_000
const DUPLICATE_ERROR = "Une communication identique a été envoyée il y a moins de 10 minutes : vérifiez l'historique avant de la renvoyer."
/** Sends at a time: a relay throttles a burst of parallel connections (#1894). */
const BATCH_SIZE = 5

// Synchronous, admin-triggered broadcast to the opted-in beta-tester (AdminUser) pool — see
// issue #200. Not a queue: a handful of recipients, sent by hand, not periodically. Best-effort
// per recipient (one failed send doesn't stop the rest), logged as a single ProductUpdateSend row.
// The row is written first, under a lock, so a double click or a second tab cannot send the same
// communication twice (#1894); its success count is filled in once the sends are done.
export async function POST(req: Request) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard
  const { db, session } = guard

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return validationError(parsed.error)
  const { subject, content } = parsed.data

  const recipients = await db.adminUser.findMany({
    where: { isActive: true, receiveProductUpdates: true, ...PRODUCT_UPDATE_RECIPIENT_WHERE },
    select: { id: true, email: true, name: true },
  })

  const claimed = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('product-update-send'))`
    const recent = await tx.productUpdateSend.findFirst({
      where: { subject, content, createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) } },
      select: { id: true },
    })
    if (recent) return null
    return tx.productUpdateSend.create({
      data: { subject, content, sentByAdminId: session.user?.id ?? null, recipientCount: recipients.length, successCount: 0 },
      select: { id: true },
    })
  })
  if (!claimed) return NextResponse.json({ error: DUPLICATE_ERROR }, { status: 409 })

  let successCount = 0
  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    await Promise.all(
      recipients.slice(i, i + BATCH_SIZE).map(async (admin) => {
        const unsubscribeUrl = `${BASE_URL}/api/public/product-updates/unsubscribe?admin=${admin.id}&token=${unsubscribeToken(admin.id)}`
        const result = await sendNotification({
          kind: "product_update",
          recipient: { email: admin.email, name: admin.name },
          data: { subject, content, unsubscribeUrl },
        })
        if (result.ok) successCount++
      }),
    )
  }

  const send = await db.productUpdateSend.update({ where: { id: claimed.id }, data: { successCount } })
  return NextResponse.json(send, { status: 201 })
}
