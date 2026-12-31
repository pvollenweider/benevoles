// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { randomBytes } from "crypto"
import { frenchAnswers } from "@/i18n/answers"
import { prisma } from "@/lib/prisma"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { hashToken } from "@/lib/token-hash"
import { normalizeEmail } from "@/lib/email-address"
import { deliverAfterResponse, enqueueNotifications } from "@/lib/notifications/outbox"
import { canSelfReactivate, REACTIVATION_LINK_HOURS } from "@/lib/org-reactivation"
import { isOrgAccountRole } from "@/lib/permissions"
import { withResponseFloor } from "@/lib/response-floor"
import { takeRecipientBudget } from "@/lib/password-recovery"
import { alertRefusedAtRequest, recipientSourceWindowKey, recipientWindowKey, sendLimits } from "@/lib/notifications/send-limits"
import { recordLimitHit } from "@/lib/notifications/limit-hits"
import { bumpPlatformCounter } from "@/lib/usage-stats"

const common = frenchAnswers("commonAnswers")

/**
 * « Réactiver mon espace » (#811), step 1: an address. When it belongs to an active administrator
 * of a space deactivated for inactivity, a single-use link goes to it. The answer is the same in
 * every case, so the form tells nobody which addresses or spaces exist.
 */
export async function POST(req: Request) {
  // The known and the unknown address answer in the same time (src/lib/response-floor.ts, SEC-008).
  return withResponseFloor(() => handle(req))
}

async function handle(req: Request): Promise<Response> {
  const source = getClientIp(req)
  const rl = await rateLimit(source, "org-reactivation", 5, 60 * 60 * 1000)
  if (!rl.ok) return NextResponse.json({ ok: true })

  const { email } = await req.json().catch(() => ({}))
  if (typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json({ error: common("invalidEmail") }, { status: 400 })
  }

  const admin = await prisma.adminUser.findUnique({
    where: { email: normalizeEmail(email) },
    select: {
      id: true, name: true, email: true, isActive: true, role: true,
      organization: { select: { name: true, active: true, suspendedAt: true, inactivityDeactivatedAt: true } },
    },
  })
  // An administrator's address only: a front-desk account (#1142) cannot bring the space back.
  if (!admin || !admin.isActive || !isOrgAccountRole(admin.role) || !admin.organization || !canSelfReactivate(admin.organization)) {
    return NextResponse.json({ ok: true })
  }

  const secret = randomBytes(32).toString("hex")
  const expiresAt = new Date(Date.now() + REACTIVATION_LINK_HOURS * 60 * 60 * 1000)
  const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "")
  const reactivateUrl = `${APP_URL}/admin/reactivate/confirm?token=${secret}`

  // The token and the email carrying it commit together. The email has no organisation: every
  // email of a deactivated organisation is refused at send time (#814), and this one must go.
  // The per-recipient cap is taken here, before the link is replaced (#1792, as SEC-002 for the
  // password): over it, the link already received keeps working and no email is queued. This
  // source's share first, so one network cannot use the whole budget of a known address.
  const outcome = await prisma.$transaction(async (tx) => {
    if (!(await takeRecipientBudget(tx, recipientSourceWindowKey(admin.email, source, "org_reactivation"), sendLimits().recipientPerSourcePerHour))) return "over_source_cap" as const
    if (!(await takeRecipientBudget(tx, recipientWindowKey(admin.email, "org_reactivation"), sendLimits().recipientPerHour))) return "over_cap" as const
    await tx.adminUser.update({
      where: { id: admin.id },
      data: { orgReactivationTokenHash: hashToken(secret), orgReactivationExpiresAt: expiresAt },
    })
    return enqueueNotifications([{
      kind: "org_reactivation",
      organizationId: null,
      recipient: { email: admin.email, name: admin.name },
      data: { adminName: admin.name, organizationName: admin.organization!.name, reactivateUrl, hours: REACTIVATION_LINK_HOURS },
    }], tx)
  })
  if (Array.isArray(outcome)) deliverAfterResponse(outcome)
  if (outcome === "over_cap") {
    // Counted like an email dropped at delivery: the operator's limit page and alert.
    await bumpPlatformCounter("emails_dropped")
    await recordLimitHit({ organizationId: null, limit: "recipient_per_hour", kind: "org_reactivation", outcome: "refused" })
    await alertRefusedAtRequest(null, "org_reactivation", admin.email)
  }

  return NextResponse.json({ ok: true })
}
