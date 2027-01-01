// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchTexts, serverTexts } from "@/i18n/answers"
import { inviteLink } from "@/lib/invite-link"
import { requireSuperAdmin } from "@/lib/auth-guard"
import { notFoundResponse } from "@/lib/api-error"
import { prisma } from "@/lib/prisma"
import { sendNotification } from "@/lib/notifications"
import { generateToken } from "@/lib/utils"
import { hashToken } from "@/lib/token-hash"
import { configuredAppUrl } from "@/lib/urls"
import { ORG_ACCOUNT_ROLE_WHERE } from "@/lib/permissions"
import { NEVER_ACTIVATED_WHERE } from "@/lib/admin-invitation"

const common = serverTexts("commonAnswers")
const say = frenchTexts("operatorAnswers")

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard

  const { id } = await params
  // Optional: which pending administrator, when the organisation has several.
  const body = await req.json().catch(() => ({})) as { adminId?: unknown }
  const adminId = typeof body?.adminId === "string" ? body.adminId : undefined

  const org = await prisma.organization.findUnique({
    where: { id },
    select: {
      name: true,
      admins: {
        // An administrator's invitation: a front-desk account (#1142) is never invited from here.
        where: { isActive: false, setupTokenHash: { not: null }, ...ORG_ACCOUNT_ROLE_WHERE, ...(adminId ? { id: adminId } : {}) },
        select: { id: true, email: true, name: true },
        take: 1,
      },
    },
  })

  if (!org) return notFoundResponse(common("orgUnknown"))

  const admin = org.admins[0]
  if (!admin) return notFoundResponse(say("nobodyToActivate"))

  // Only the hash is stored (#269), so a resend issues a fresh link (and a fresh 7-day window);
  // the previous link stops working.
  const setupToken = generateToken()
  // Conditional on the never-activated state in the write itself (#1142): if the account was
  // activated since the read, no row matches and nothing is sent, rather than installing a setup
  // link on an active account.
  const { count } = await prisma.adminUser.updateMany({
    where: { id: admin.id, ...NEVER_ACTIVATED_WHERE },
    data: { setupTokenHash: hashToken(setupToken), setupTokenExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
  })
  if (count === 0) return notFoundResponse(say("nobodyToActivate"))

  // Read at request time: Next inlines direct NEXT_PUBLIC_* accesses at build time.
  const inviteUrl = inviteLink(configuredAppUrl(), setupToken)

  const result = await sendNotification({
    kind: "admin_invite",
    recipient: { email: admin.email, name: admin.name },
    organizationId: id,
    data: { adminName: admin.name, organizationName: org.name, inviteUrl },
  })

  // The token is already rotated: whatever happened to the email, the caller needs the new link,
  // so the email outcome is part of a successful answer rather than an error status.
  return NextResponse.json({ ok: true, sent: result.ok, emailError: result.ok ? null : result.reason, inviteUrl, email: admin.email })
}
