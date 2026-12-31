// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { requireSuperAdmin } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { passwordSchema } from "@/lib/password-answer"
import { RESET_LINK_REVOKED } from "@/lib/password-reset-revocation"
import { PASSWORD_CHECK_BLOCKED, beginPasswordCheck } from "@/lib/admin-session"
import { getClientIp } from "@/lib/rate-limit"
import { notFoundResponse, tooManyRequestsResponse, validationError } from "@/lib/api-error"

const say = frenchAnswers("operatorAnswers")

const schema = z
  .object({
    email: z.string().trim().toLowerCase().email().optional(),
    currentPassword: z.string().min(1),
    newPassword: passwordSchema.optional(),
  })
  .refine((d) => d.email || d.newPassword, {
    message: say("profile.nothing"),
  })

export async function PATCH(req: Request) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard
  const { session } = guard

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return validationError(parsed.error)
  const { email, currentPassword, newPassword } = parsed.data

  const user = await prisma.adminUser.findUnique({ where: { id: session.user.id } })
  if (!user) return notFoundResponse(say("profile.notFound"))

  // Failed checks are limited per account and IP (#358), counted before bcrypt runs.
  const ip = getClientIp(req)
  const check = await beginPasswordCheck(ip, user.id)
  if (!check.allowed) {
    return tooManyRequestsResponse(PASSWORD_CHECK_BLOCKED)
  }
  const valid = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!valid) {
    // The failure stays counted.
    return NextResponse.json({ error: say("profile.wrongPassword") }, { status: 400 })
  }
  await check.succeeded()

  if (email && email !== user.email) {
    const conflict = await prisma.adminUser.findUnique({ where: { email } })
    if (conflict) return NextResponse.json({ error: say("profile.emailTaken") }, { status: 409 })
  }

  const emailChanged = !!email && email !== user.email
  await prisma.adminUser.update({
    where: { id: user.id },
    data: {
      ...(email ? { email } : {}),
      // A new password ends every session opened before (#360); the form signs in again.
      ...(newPassword ? { passwordHash: await bcrypt.hash(newPassword, 12), sessionVersion: { increment: 1 } } : {}),
      // A new password or a new address revokes a reset link still pending
      // (src/lib/password-recovery.ts): a link sent before, possibly to the old inbox, keeps no
      // authority over the account. An email still queued with it is cancelled at delivery.
      ...(newPassword || emailChanged ? RESET_LINK_REVOKED : {}),
    },
  })

  return NextResponse.json({ ok: true })
}
