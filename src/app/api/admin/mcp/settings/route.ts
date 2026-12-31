// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { canAdoptBeta } from "@/lib/beta-access"
import { revokeMcpAccess, withdrawPersonalScopes } from "@/lib/mcp-oauth-store"
import { adminActor, logOrgEvent } from "@/lib/org-log"
// The switch is a column of the Organization row (not a tenant-scoped model); grants are deleted by organizationId.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("settingsAnswers")

/**
 * The organisation's switches for AI assistants (#1742). Owner only.
 * - `enabled`: switching off deletes every grant of the organisation, with its tokens; switching on
 *   again asks each organiser to consent again. Switching on is a beta adoption (« aiAssistants »,
 *   src/lib/beta-capabilities.ts): refused unless the capability is open and the organisation takes
 *   part in the beta. Switching off, and the personal-data switch of an organisation already on,
 *   stay allowed (what is in use never depends on the beta).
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
  if (!parsed.success) return NextResponse.json({ error: common("invalidDemand") }, { status: 400 })
  let revoked = 0
  let betaRefused = false
  // Read and written under the organisation's row lock (audit A4): a consent in progress locks the
  // same row (createAuthorizationCode), so either it commits first and its grant is deleted here,
  // or it waits and sees the switch off. Two owners switching at once are serialised the same way.
  const before = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`
    const current = await tx.organization.findUnique({ where: { id: organizationId }, select: { mcpEnabled: true, mcpPersonalDataAllowed: true } })
    if (!current) return null
    const enabled = parsed.data.enabled ?? current.mcpEnabled
    const personalData = parsed.data.personalData ?? current.mcpPersonalDataAllowed
    if (enabled && !current.mcpEnabled && !(await canAdoptBeta(organizationId, "aiAssistants", tx))) {
      betaRefused = true
      return current
    }
    await tx.organization.update({ where: { id: organizationId }, data: { mcpEnabled: enabled, mcpPersonalDataAllowed: personalData } })
    if (!enabled) revoked = await revokeMcpAccess(tx, { organizationId })
    else if (current.mcpPersonalDataAllowed && !personalData) await withdrawPersonalScopes(organizationId, tx)
    return current
  })
  if (!before) return NextResponse.json({ error: common("orgUnknown") }, { status: 404 })
  const enabled = parsed.data.enabled ?? before.mcpEnabled
  const personalData = parsed.data.personalData ?? before.mcpPersonalDataAllowed
  if (betaRefused) {
    return NextResponse.json({ error: say("assistantsBeta") }, { status: 403 })
  }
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
