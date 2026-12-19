import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import { randomBytes } from "crypto"

const m = vi.hoisted(() => ({
  regFindMany: vi.fn(), regUpdateMany: vi.fn(),
  leaderFindMany: vi.fn(), leaderUpdateMany: vi.fn(),
  inviteFindMany: vi.fn(), inviteUpdateMany: vi.fn(),
  availabilityFindMany: vi.fn().mockResolvedValue([]), availabilityUpdateMany: vi.fn(),
  orgLinkFindMany: vi.fn().mockResolvedValue([]), orgLinkUpdateMany: vi.fn(),
  adminFindMany: vi.fn().mockResolvedValue([]), adminUpdateMany: vi.fn(),
}))
vi.mock("../prisma", () => ({
  prisma: {
    registration: { findMany: m.regFindMany, updateMany: m.regUpdateMany },
    sectorLeader: { findMany: m.leaderFindMany, updateMany: m.leaderUpdateMany },
    memberInvite: { findMany: m.inviteFindMany, updateMany: m.inviteUpdateMany },
    availabilityRequest: { findMany: m.availabilityFindMany, updateMany: m.availabilityUpdateMany },
    volunteer: { findMany: m.orgLinkFindMany, updateMany: m.orgLinkUpdateMany },
    adminUser: { findMany: m.adminFindMany, updateMany: m.adminUpdateMany },
  },
}))

import { encryptLegacyTokens } from "../token-encryption-job"
import { decryptValue, encryptToken, keyring } from "../token-vault"

const oldKey = randomBytes(32)
const newKey = randomBytes(32)
const b64 = (k: Buffer) => k.toString("base64")

// Routes each findMany to the "legacy" or "encrypted" rows depending on the query.
function rows(legacy: unknown[], encrypted: unknown[]) {
  return vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
    const isLegacy = "editTokenLegacy" in where || "tokenLegacy" in where
    return isLegacy ? legacy : encrypted
  })
}

beforeEach(() => {
  for (const fn of Object.values(m)) fn.mockReset()
  // The availability links (#1146): none in these cases.
  m.availabilityFindMany.mockResolvedValue([])
  m.orgLinkFindMany.mockResolvedValue([])
  m.orgLinkUpdateMany.mockResolvedValue({ count: 1 })
  m.adminFindMany.mockResolvedValue([])
  m.regFindMany.mockImplementation(rows([], []))
  m.leaderFindMany.mockImplementation(rows([], []))
  m.inviteFindMany.mockImplementation(rows([], []))
  for (const fn of [m.regUpdateMany, m.leaderUpdateMany, m.inviteUpdateMany]) fn.mockResolvedValue({ count: 1 })
})
afterEach(() => vi.unstubAllEnvs())

describe("encryptLegacyTokens (#290, #313)", () => {
  it("does nothing without a key", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", "")
    expect(await encryptLegacyTokens()).toEqual({ enabled: false })
    expect(m.regFindMany).not.toHaveBeenCalled()
  })

  it("encrypts clear-text tokens with the current key and clears them, conditionally on the value read", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", b64(newKey))
    vi.stubEnv("TOKEN_ENCRYPTION_KEY_ID", "k2")
    m.regFindMany.mockImplementation(rows([{ id: "r1", editTokenLegacy: "reg-tok" }], []))
    m.leaderFindMany.mockImplementation(rows([{ id: "l1", tokenLegacy: "leader-tok" }], []))

    const res = await encryptLegacyTokens()
    expect(res).toMatchObject({ enabled: true, keyId: "k2", encrypted: { registrations: 1, sectorLeaders: 1, memberInvites: 0, availabilityRequests: 0 } })

    const call = m.regUpdateMany.mock.calls[0][0]
    expect(call.where).toEqual({ id: "r1", editTokenLegacy: "reg-tok" })
    expect(call.data.editTokenLegacy).toBeNull()
    expect(call.data.editTokenEnc.startsWith("v2:k2:")).toBe(true)
    expect(decryptValue(call.data.editTokenEnc, keyring())).toBe("reg-tok")
  })

  it("re-encrypts values from a previous key and v1 values with the current key (rotation)", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", b64(newKey))
    vi.stubEnv("TOKEN_ENCRYPTION_KEY_ID", "k2")
    vi.stubEnv("TOKEN_ENCRYPTION_PREVIOUS_KEYS", `k1:${b64(oldKey)}`)
    const fromOldKey = encryptToken("old-tok", oldKey, "k1")
    const fromV1 = encryptToken("v1-tok", oldKey)
    m.regFindMany.mockImplementation(rows([], [{ id: "r1", editTokenEnc: fromOldKey }, { id: "r2", editTokenEnc: fromV1 }]))

    const res = await encryptLegacyTokens()
    expect(res).toMatchObject({ reencrypted: { registrations: 2 } })
    const [first, second] = m.regUpdateMany.mock.calls.map((c) => c[0])
    expect(first.where).toEqual({ id: "r1", editTokenEnc: fromOldKey })
    expect(first.data.editTokenEnc.startsWith("v2:k2:")).toBe(true)
    expect(decryptValue(first.data.editTokenEnc, keyring())).toBe("old-tok")
    expect(decryptValue(second.data.editTokenEnc, keyring())).toBe("v1-tok")
  })

  it("re-encrypts the super admin's second-factor secrets, confirmed and pending, on rotation (pentest F6)", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", b64(newKey))
    vi.stubEnv("TOKEN_ENCRYPTION_KEY_ID", "k2")
    vi.stubEnv("TOKEN_ENCRYPTION_PREVIOUS_KEYS", `k1:${b64(oldKey)}`)
    const secret = encryptToken("JBSWY3DPEHPK3PXP", oldKey, "k1")
    const pending = encryptToken('{"s":"X"}', oldKey, "k1")
    m.adminFindMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
      "totpSecretEnc" in where ? [{ id: "a1", totpSecretEnc: secret }] : [{ id: "a1", totpPendingSecretEnc: pending }])
    m.adminUpdateMany.mockResolvedValue({ count: 1 })

    const res = await encryptLegacyTokens()
    expect(res).toMatchObject({ reencrypted: { adminTotpSecrets: 1, adminTotpPending: 1 } })
    const [first, second] = m.adminUpdateMany.mock.calls.map((c) => c[0])
    expect(first.where).toEqual({ id: "a1", totpSecretEnc: secret })
    expect(decryptValue(first.data.totpSecretEnc, keyring())).toBe("JBSWY3DPEHPK3PXP")
    expect(first.data.totpSecretEnc.startsWith("v2:k2:")).toBe(true)
    expect(second.where).toEqual({ id: "a1", totpPendingSecretEnc: pending })
    expect(decryptValue(second.data.totpPendingSecretEnc, keyring())).toBe('{"s":"X"}')
  })

  it("encrypts and re-encrypts the organisation-wide link on the Volunteer row (#1429)", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", b64(newKey))
    vi.stubEnv("TOKEN_ENCRYPTION_KEY_ID", "k2")
    vi.stubEnv("TOKEN_ENCRYPTION_PREVIOUS_KEYS", `k1:${b64(oldKey)}`)
    const old = encryptToken("org-old", oldKey, "k1")
    m.orgLinkFindMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
      "orgLinkTokenLegacy" in where ? [{ id: "v1", orgLinkTokenLegacy: "org-legacy" }] : [{ id: "v2", orgLinkTokenEnc: old }])

    const res = await encryptLegacyTokens()
    expect(res).toMatchObject({ encrypted: { orgLinks: 1 }, reencrypted: { orgLinks: 1 } })
    const [legacy, rotation] = m.orgLinkUpdateMany.mock.calls.map((c) => c[0])
    expect(legacy.where).toEqual({ id: "v1", orgLinkTokenLegacy: "org-legacy" })
    expect(legacy.data.orgLinkTokenLegacy).toBeNull()
    expect(decryptValue(legacy.data.orgLinkTokenEnc, keyring())).toBe("org-legacy")
    expect(rotation.where).toEqual({ id: "v2", orgLinkTokenEnc: old })
    expect(decryptValue(rotation.data.orgLinkTokenEnc, keyring())).toBe("org-old")
  })

  it("skips a value it cannot read, counts it, and goes on with the other rows and tables (#1803)", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", b64(newKey))
    vi.stubEnv("TOKEN_ENCRYPTION_KEY_ID", "k2")
    vi.stubEnv("TOKEN_ENCRYPTION_PREVIOUS_KEYS", `k1:${b64(oldKey)}`)
    // Under a key dropped too early: no longer in the keyring.
    const lost = encryptToken("lost-tok", randomBytes(32), "k0")
    const fromOldKey = encryptToken("old-tok", oldKey, "k1")
    m.regFindMany.mockImplementation(rows([], [{ id: "r0", editTokenEnc: lost }, { id: "r1", editTokenEnc: fromOldKey }]))
    const old = encryptToken("org-old", oldKey, "k1")
    m.orgLinkFindMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
      "orgLinkTokenLegacy" in where ? [] : [{ id: "v2", orgLinkTokenEnc: old }])

    const res = await encryptLegacyTokens()
    expect(res).toMatchObject({ reencrypted: { registrations: 1, orgLinks: 1 }, unreadable: { registrations: 1 } })
    expect(m.regUpdateMany.mock.calls.map((c) => c[0].where.id)).toEqual(["r1"])
  })

  it("stops a table whose batch is only unreadable values, instead of reading it again and again (#1803)", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", b64(newKey))
    vi.stubEnv("TOKEN_ENCRYPTION_KEY_ID", "k2")
    const lost = (id: string) => ({ id, editTokenEnc: encryptToken("x", randomBytes(32), "k0") })
    m.regFindMany.mockImplementation(rows([], [lost("r1"), lost("r2")]))
    const res = await encryptLegacyTokens({ batchSize: 2 })
    expect(res).toMatchObject({ unreadable: { registrations: 2 } })
    expect(m.regFindMany.mock.calls.filter(([q]) => !("editTokenLegacy" in q.where))).toHaveLength(1)
  })

  it("keeps going batch after batch until drained", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", b64(newKey))
    let call = 0
    m.regFindMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => {
      if (!("editTokenLegacy" in where)) return []
      call++
      return call === 1 ? [{ id: "r1", editTokenLegacy: "a" }, { id: "r2", editTokenLegacy: "b" }] : call === 2 ? [{ id: "r3", editTokenLegacy: "c" }] : []
    })
    const res = await encryptLegacyTokens({ batchSize: 2 })
    expect(res).toMatchObject({ encrypted: { registrations: 3 } })
  })
})
