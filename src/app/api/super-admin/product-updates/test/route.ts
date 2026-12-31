// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { requireSuperAdmin } from "@/lib/auth-guard"
import { sendNotification } from "@/lib/notifications"
import { unsubscribeToken } from "@/lib/product-updates"
import { z } from "zod"
import { notFoundResponse, validationError } from "@/lib/api-error"

const say = frenchAnswers("operatorAnswers")

const schema = z.object({
  subject: z.string().min(1).max(150),
  content: z.string().min(1).max(10000),
  // Optional override so a test can be previewed on any mailbox/client, not just the calling
  // super admin's own address — see #235.
  email: z.string().trim().email().max(255).optional(),
})

const BASE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "")

// Sends only to the calling super admin, and never recorded in the ProductUpdateSend history —
// a preview, not a broadcast. See issue #200's "Envoyer un test".
export async function POST(req: Request) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard
  const { db, session } = guard

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return validationError(parsed.error)
  const { subject, content, email } = parsed.data

  if (!session.user?.id) return NextResponse.json({ error: say("session") }, { status: 401 })
  const self = await db.adminUser.findUnique({ where: { id: session.user.id }, select: { id: true, email: true, name: true } })
  if (!self) return notFoundResponse(say("accountUnknown"))

  // The unsubscribe link always signs the calling super admin's own id, even when the test is
  // sent to a custom address — that address isn't necessarily a real AdminUser, and this is only
  // ever a preview (see the comment above), never an actual subscription to unsubscribe from.
  const unsubscribeUrl = `${BASE_URL}/api/public/product-updates/unsubscribe?admin=${self.id}&token=${unsubscribeToken(self.id)}`
  const result = await sendNotification({
    kind: "product_update",
    recipient: email ? { email, name: "Test" } : { email: self.email, name: self.name },
    data: { subject: `[Test] ${subject}`, content, unsubscribeUrl },
  })

  if (!result.ok) return NextResponse.json({ error: say("testFailed") }, { status: 502 })
  return NextResponse.json({ success: true })
}
