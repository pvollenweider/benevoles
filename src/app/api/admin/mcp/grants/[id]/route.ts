// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logOrgEvent } from "@/lib/org-log"
import { hasLevel } from "@/lib/permissions"
// Grants are read and deleted by id within the session's organisation (not a tenant-scoped model).
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"

const say = frenchAnswers("accountAnswers")

/**
 * Withdraws an assistant's access (#1742, lot 2): deletes the grant, its codes and tokens, so the
 * assistant's next call is refused. An owner may withdraw any grant of the organisation; an
 * organiser only their own. Another organisation's grant is « not found », like an unknown one.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { organizationId, session } = guard
  const { id } = await params

  const grant = await prisma.mcpGrant.findFirst({ where: { id, organizationId }, select: { id: true, adminUserId: true, clientId: true, clientName: true } })
  if (!grant) return NextResponse.json({ error: say("assistant.grantNotFound") }, { status: 404 })
  if (!hasLevel(session.user?.role, "owner") && grant.adminUserId !== session.user?.id) {
    return NextResponse.json({ error: say("assistant.ownerOnly") }, { status: 403 })
  }

  await prisma.mcpGrant.deleteMany({ where: { id: grant.id, organizationId } })
  await logOrgEvent({
    organizationId,
    actor: adminActor(session),
    action: "organization.mcp_grant_revoked",
    entityType: "Organization",
    entityId: organizationId,
    changes: { assistant: { from: grant.clientName, to: null } },
  })
  return NextResponse.json({ ok: true })
}
