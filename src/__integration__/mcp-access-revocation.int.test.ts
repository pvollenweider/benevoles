import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

/**
 * Audit A4 of the organiser MCP connector, against a real Postgres: an authorisation made invalid
 * is deleted, not just refused, and a consent racing the owner's switch-off never writes a grant
 * after the deletion (both lock the organisation's row).
 */

const superAdmin = vi.hoisted(() => ({ user: { id: "sa-int", role: "super_admin", name: "Opérateur", email: "ops@example.org" } }))
vi.mock("@/lib/auth-guard", () => ({ requireSuperAdmin: async () => ({ db: {}, session: superAdmin }) }))

import { prisma } from "@/lib/prisma"
import { MCP_GLOBAL_SETTING_KEY, setMcpGlobalSwitch } from "@/lib/mcp-global-switch"
import { createAuthorizationCode, exchangeAuthorizationCode, revokeMcpAccess } from "@/lib/mcp-oauth-store"
import { PATCH as patchOrganization } from "@/app/api/super-admin/organizations/[id]/route"

const url = process.env.DATABASE_URL
const tag = `int-mcp-a4-${Date.now()}`
const CLIENT = "https://claude.ai/oauth/mcp-oauth-client-metadata"

describe.skipIf(!url)("MCP authorisations follow the organisation's state (audit A4, Postgres)", () => {
  const orgIds: string[] = []
  let previousSwitch: unknown = undefined

  beforeAll(async () => {
    previousSwitch = (await prisma.platformSetting.findUnique({ where: { key: MCP_GLOBAL_SETTING_KEY } }))?.value
    await prisma.$transaction((tx) => setMcpGlobalSwitch(tx, true, new Date(Date.now() - 60_000)))
  })

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: { in: orgIds } } })
    await prisma.adminUser.deleteMany({ where: { email: { startsWith: tag } } })
    if (previousSwitch === undefined) await prisma.platformSetting.deleteMany({ where: { key: MCP_GLOBAL_SETTING_KEY } })
    else await prisma.platformSetting.update({ where: { key: MCP_GLOBAL_SETTING_KEY }, data: { value: previousSwitch as object } })
    await prisma.$disconnect()
  })

  async function space(suffix: string) {
    const org = await prisma.organization.create({ data: { name: `Comité ${tag} ${suffix}`, slug: `${tag}-${suffix}`, mcpEnabled: true } })
    orgIds.push(org.id)
    const admin = await prisma.adminUser.create({ data: { email: `${tag}-${suffix}@example.org`, name: "Julie Morel", passwordHash: "x", role: "admin", isActive: true, organizationId: org.id } })
    return { org, admin }
  }

  const consentOf = (s: Awaited<ReturnType<typeof space>>) => createAuthorizationCode({
    adminUserId: s.admin.id, organizationId: s.org.id, sessionVersion: s.admin.sessionVersion, clientId: CLIENT, clientName: "Claude",
    scopes: ["read:events"], redirectUri: "https://claude.ai/api/mcp/auth_callback", codeChallenge: "x".repeat(43), resource: "https://www.benevol.app/api/mcp",
  })

  it("suspending an organisation deletes its grants and tokens; another organisation keeps its own", async () => {
    const a = await space("suspended")
    const b = await space("other")
    expect((await consentOf(a)).ok).toBe(true)
    expect((await consentOf(b)).ok).toBe(true)
    const req = new Request("http://localhost/x", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ suspended: true, suspensionReason: "Enquête en cours" }) })
    expect((await patchOrganization(req, { params: Promise.resolve({ id: a.org.id }) })).status).toBe(200)
    expect(await prisma.mcpGrant.count({ where: { organizationId: a.org.id } })).toBe(0)
    expect(await prisma.mcpAuthCode.count({ where: { grant: { organizationId: a.org.id } } })).toBe(0)
    expect(await prisma.mcpGrant.count({ where: { organizationId: b.org.id } })).toBe(1)
  })

  it("a consent that reaches the organisation's row while the owner switches off waits, then writes nothing", async () => {
    const s = await space("race")
    let signalLocked!: () => void
    const locked = new Promise<void>((resolve) => { signalLocked = resolve })
    let release!: () => void
    const held = new Promise<void>((resolve) => { release = resolve })
    // The owner's switch-off, as the settings route does it: row lock, update, deletion.
    const switchOff = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Organization" WHERE "id" = ${s.org.id} FOR UPDATE`
      signalLocked()
      await held
      await tx.organization.update({ where: { id: s.org.id }, data: { mcpEnabled: false } })
      await revokeMcpAccess(tx, { organizationId: s.org.id })
    }, { timeout: 20_000 })
    await locked
    let settled = false
    const consent = consentOf(s).finally(() => { settled = true })
    await new Promise((resolve) => setTimeout(resolve, 300))
    // Blocked on the row lock while the switch-off is open.
    expect(settled).toBe(false)
    release()
    await switchOff
    expect(await consent).toEqual({ ok: false, reason: "closed" })
    expect(await prisma.mcpGrant.count({ where: { organizationId: s.org.id } })).toBe(0)
  })

  it("switching the connector off for the platform deletes every grant in the same transaction", async () => {
    const s = await space("global")
    expect((await consentOf(s)).ok).toBe(true)
    const off = await prisma.$transaction((tx) => setMcpGlobalSwitch(tx, false))
    expect(off.state === "closed" && off.deleted).toBeGreaterThanOrEqual(1)
    expect(await prisma.mcpGrant.count({ where: { organizationId: s.org.id } })).toBe(0)
    expect(await consentOf(s)).toEqual({ ok: false, reason: "closed" })
    const on = await prisma.$transaction((tx) => setMcpGlobalSwitch(tx, true))
    expect(on.state).toBe("opened")
    // A second « on » keeps the opening date: it must not kill the tokens issued since.
    const again = await prisma.$transaction((tx) => setMcpGlobalSwitch(tx, true))
    expect(again).toEqual({ state: "already_open", since: on.state === "opened" ? on.since : null })
  })

  it("an authorisation code replayed after its exchange deletes the pair it issued, under the code's row lock", async () => {
    const s = await space("replay")
    const verifier = "v".repeat(43)
    const challenge = (await import("node:crypto")).createHash("sha256").update(verifier).digest("base64url")
    const r = await createAuthorizationCode({
      adminUserId: s.admin.id, organizationId: s.org.id, sessionVersion: s.admin.sessionVersion, clientId: CLIENT, clientName: "Claude",
      scopes: ["read:events"], redirectUri: "https://claude.ai/api/mcp/auth_callback", codeChallenge: challenge, resource: "https://www.benevol.app/api/mcp",
    })
    if (!r.ok) throw new Error(r.reason)
    const input = { code: r.code, clientId: CLIENT, redirectUri: "https://claude.ai/api/mcp/auth_callback", codeVerifier: verifier, resource: null }
    expect((await exchangeAuthorizationCode(input, "https://www.benevol.app/api/mcp")).ok).toBe(true)
    expect(await prisma.mcpToken.count({ where: { grant: { organizationId: s.org.id } } })).toBe(2)
    expect(await exchangeAuthorizationCode(input, "https://www.benevol.app/api/mcp")).toMatchObject({ ok: false, error: "invalid_grant" })
    expect(await prisma.mcpToken.count({ where: { grant: { organizationId: s.org.id } } })).toBe(0)
  })
})
