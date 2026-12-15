// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { requireOrgSession } from "@/lib/auth-guard"
import { withdrawPersonalScopes } from "@/lib/mcp-oauth-store"
import { adminActor, logOrgEvent } from "@/lib/org-log"
// The switch is a column of the Organization row (not a tenant-scoped model); grants are deleted by organizationId.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"

/**
 * The organisation's switches for AI assistants (#1742). Owner only.
 * - `enabled`: switching off deletes every grant of the organisation, with its tokens; switching on
 *   again asks each organiser to consent again.
 * - `personalData` (lot 3): whether assistants may be granted volunteers' contact details and
 *   answers. Switching it off removes those two rights from every token at once.
 * Logged in the organisation's activity.
 */
const bodySchema = z.strictObject({ enabled: z.boolean().optional(), personalData: z.boolean().optional() }).refine((b) => b.enabled !== undefined || b.personalData !== undefined)

export async function PATCH(req: Request) {
  const guard = await requireOrgSession("owner")
  if (guard instanceof NextResponse) return guard
  const { organizationId, session } = guard

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Demande invalide." }, { status: 400 })
  const before = await prisma.organization.findUnique({ where: { id: organizationId }, select: { mcpEnabled: true, mcpPersonalDataAllowed: true } })
  if (!before) return NextResponse.json({ error: "Organisation introuvable." }, { status: 404 })
  const enabled = parsed.data.enabled ?? before.mcpEnabled
  const personalData = parsed.data.personalData ?? before.mcpPersonalDataAllowed
  let revoked = 0
  await prisma.$transaction(async (tx) => {
    await tx.organization.update({ where: { id: organizationId }, data: { mcpEnabled: enabled, mcpPersonalDataAllowed: personalData } })
    if (!enabled) revoked = (await tx.mcpGrant.deleteMany({ where: { organizationId } })).count
    else if (before.mcpPersonalDataAllowed && !personalData) await withdrawPersonalScopes(organizationId, tx)
  })
  if (before.mcpPersonalDataAllowed !== personalData) {
    await logOrgEvent({
      organizationId,
      actor: adminActor(session),
      action: personalData ? "organization.mcp_personal_data_allowed" : "organization.mcp_personal_data_withdrawn",
      entityType: "Organization",
      entityId: organizationId,
      changes: { mcpPersonalDataAllowed: { from: before.mcpPersonalDataAllowed, to: personalData } },
    })
  }
  if (before.mcpEnabled !== enabled || revoked > 0) {
    await logOrgEvent({
      organizationId,
      actor: adminActor(session),
      action: enabled ? "organization.mcp_enabled" : "organization.mcp_disabled",
      entityType: "Organization",
      entityId: organizationId,
      changes: { mcpEnabled: { from: before.mcpEnabled, to: enabled }, ...(revoked > 0 ? { revokedGrants: { from: revoked, to: 0 } } : {}) },
    })
  }
  return NextResponse.json({ enabled, personalData, revokedGrants: revoked })
}
