// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it } from "vitest"

/**
 * The connector's daily token prune on a real Postgres (#1856): a family goes as a whole once none
 * of its refresh tokens is alive, in one statement; a used refresh token goes once it has expired,
 * while its family keeps refreshing; an unused one, alive or not, stays while the family lives.
 */

import { prisma } from "@/lib/prisma"
import { MCP_GLOBAL_SETTING_KEY, setMcpGlobalSwitch } from "@/lib/mcp-global-switch"
import { createAuthorizationCode, pruneMcpAuthorisations } from "@/lib/mcp-oauth-store"

const url = process.env.DATABASE_URL
const tag = `int-mcp-prune-${Date.now()}`
const CLIENT = "https://claude.ai/oauth/mcp-oauth-client-metadata"
const HOUR = 3_600_000

describe.skipIf(!url)("MCP token prune (#1856, Postgres)", () => {
  let orgId = ""
  let grantId = ""
  let previousSwitch: unknown = undefined

  beforeAll(async () => {
    previousSwitch = (await prisma.platformSetting.findUnique({ where: { key: MCP_GLOBAL_SETTING_KEY } }))?.value
    await prisma.$transaction((tx) => setMcpGlobalSwitch(tx, true, new Date(Date.now() - 60_000)))
    const org = await prisma.organization.create({ data: { name: `Comité ${tag}`, slug: tag, mcpEnabled: true } })
    orgId = org.id
    const admin = await prisma.adminUser.create({ data: { email: `${tag}@example.org`, name: "Julie Morel", passwordHash: "x", role: "admin", isActive: true, organizationId: org.id } })
    expect((await createAuthorizationCode({
      adminUserId: admin.id, organizationId: org.id, sessionVersion: admin.sessionVersion, clientId: CLIENT, clientName: "Claude",
      scopes: ["read:events"], redirectUri: "https://claude.ai/api/mcp/auth_callback", codeChallenge: "x".repeat(43), resource: "https://www.benevol.app/api/mcp",
    })).ok).toBe(true)
    grantId = (await prisma.mcpGrant.findFirstOrThrow({ where: { organizationId: org.id } })).id
  })

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: orgId } })
    await prisma.adminUser.deleteMany({ where: { email: { startsWith: tag } } })
    if (previousSwitch === undefined) await prisma.platformSetting.deleteMany({ where: { key: MCP_GLOBAL_SETTING_KEY } })
    else await prisma.platformSetting.update({ where: { key: MCP_GLOBAL_SETTING_KEY }, data: { value: previousSwitch as object } })
    await prisma.$disconnect()
  })

  const token = (name: string, family: string, expiresIn: number, used: boolean) => prisma.mcpToken.create({
    data: {
      tokenHash: `${tag}-${name}`, grantId, kind: "refresh", family: `${tag}-${family}`, familyCreatedAt: new Date(Date.now() - 24 * HOUR),
      scopes: ["read:events"], resource: "https://www.benevol.app/api/mcp", expiresAt: new Date(Date.now() + expiresIn), usedAt: used ? new Date(Date.now() - 2 * HOUR) : null,
    },
  })
  const left = async () => (await prisma.mcpToken.findMany({ where: { tokenHash: { startsWith: tag } }, select: { tokenHash: true } })).map((t) => t.tokenHash.slice(tag.length + 1)).sort()

  it("keeps a live family's current token, drops its used and expired ones, and drops a dead family whole", async () => {
    // A family still refreshing: two old pairs used and expired, one used and not yet expired, the current one.
    await token("live-old-1", "live", -3 * HOUR, true)
    await token("live-old-2", "live", -HOUR, true)
    await token("live-used-valid", "live", HOUR, true)
    await token("live-current", "live", 20 * HOUR, false)
    // A family whose every refresh token expired, one of them never used.
    await token("dead-used", "dead", -5 * HOUR, true)
    await token("dead-unused", "dead", -HOUR, false)

    const pruned = await pruneMcpAuthorisations(new Date())
    expect(pruned.tokens).toBeGreaterThanOrEqual(4)
    // The used one still valid stays: presented again, it revokes the family (replay detection).
    expect(await left()).toEqual(["live-current", "live-used-valid"])
  })
})
