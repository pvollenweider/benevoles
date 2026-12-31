// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { PASSWORD_CHECK_BLOCKED, beginPasswordCheck } from "@/lib/admin-session"
import { getClientIp } from "@/lib/rate-limit"
// AdminUser (the signed-in admin's own row, by session id) isn't a tenant-scoped model.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import { passwordErrors } from "@/lib/password-answer"
import { RESET_LINK_REVOKED } from "@/lib/password-reset-revocation"
import bcrypt from "bcryptjs"
import { z } from "zod"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("accountAnswers")

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(1),
})

export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: common("invalidRequest") }, { status: 400 })
  }

  const { currentPassword, newPassword } = parsed.data

  const errors = passwordErrors(newPassword)
  if (errors.length > 0) {
    return NextResponse.json({ error: say("password.rules", { errors: errors.join(", ").toLowerCase() }), details: { errors } }, { status: 400 })
  }

  const adminId = guard.session.user.id
  if (!adminId) return NextResponse.json({ error: say("password.signedOut") }, { status: 401 })

  const admin = await prisma.adminUser.findUnique({
    where: { id: adminId },
    select: { passwordHash: true },
  })
  if (!admin) return notFoundResponse(common("accountNotFound"))

  // Failed checks are limited per account and IP (#358), counted before bcrypt runs.
  const ip = getClientIp(req)
  const check = await beginPasswordCheck(ip, adminId)
  if (!check.allowed) {
    return tooManyRequestsResponse(PASSWORD_CHECK_BLOCKED)
  }
  const valid = await bcrypt.compare(currentPassword, admin.passwordHash)
  if (!valid) {
    // The failure stays counted.
    return NextResponse.json({ error: say("password.wrong") }, { status: 400 })
  }
  await check.succeeded()

  const passwordHash = await bcrypt.hash(newPassword, 12)
  await prisma.adminUser.update({
    where: { id: adminId },
    // Ends every session opened before (#360); the form signs this one in again right after.
    // Revokes a reset link still pending (src/lib/password-recovery.ts): a link sent before the
    // change must not be able to undo it. A recovery request in flight is serialised on this row
    // and sees the new sessionVersion, so it can't bring a link back.
    data: { passwordHash, sessionVersion: { increment: 1 }, ...RESET_LINK_REVOKED },
  })

  return NextResponse.json({ ok: true })
}
