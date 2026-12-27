import { describe, it, expect, vi, beforeEach } from "vitest"

// Regression: the nightly cleanup deleted a deactivated organization but only SET NULL its admins,
// and then removed inactive ones only. An active admin outlived the organization, email and
// password hash kept indefinitely, and could still sign in (its organization no longer existed,
// so the "organization disabled" check was skipped).
const m = vi.hoisted(() => ({
  orgFindMany: vi.fn(),
  orgDeleteMany: vi.fn(),
  adminFindMany: vi.fn(),
  adminDeleteMany: vi.fn(),
  batchFindMany: vi.fn(),
  batchDeleteMany: vi.fn(),
  orgLogDeleteMany: vi.fn(),
}))

const videoFeedbackDeleteMany = vi.hoisted(() => vi.fn())
const teamNoteDeleteMany = vi.hoisted(() => vi.fn())
const limitHitDeleteMany = vi.hoisted(() => vi.fn())

vi.mock("@/lib/prisma", () => {
  const zero = { deleteMany: vi.fn().mockResolvedValue({ count: 0 }), updateMany: vi.fn().mockResolvedValue({ count: 0 }), findMany: vi.fn().mockResolvedValue([]) }
  const tx = {
    organization: { findMany: m.orgFindMany, deleteMany: m.orgDeleteMany, findUnique: vi.fn().mockResolvedValue(null) },
    adminUser: { findMany: m.adminFindMany, deleteMany: m.adminDeleteMany, updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    notificationOutbox: { findMany: vi.fn().mockResolvedValue([]), deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    targetedMessage: { update: vi.fn(), deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    scheduledMessage: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    sendBatch: { update: vi.fn(), updateMany: vi.fn(), findMany: m.batchFindMany, deleteMany: m.batchDeleteMany },
    orgLog: { deleteMany: m.orgLogDeleteMany },
    $executeRaw: vi.fn().mockResolvedValue(0),
  }
  return {
    prisma: {
      ...tx,
      volunteer: zero, rateLimit: zero, revokedSession: zero, deliveryOutcome: zero, emailLimitHit: { deleteMany: limitHitDeleteMany }, videoFeedback: { deleteMany: videoFeedbackDeleteMany }, teamNote: { deleteMany: teamNoteDeleteMany }, posteNote: zero, posteTask: zero, posteTaskTick: zero, replacementCallLink: zero, signupRequest: zero, signupBlock: zero, operatorLog: zero, notificationDeliveryCount: zero,
      $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
    },
  }
})
vi.mock("@/lib/env", () => ({ env: { CRON_SECRET: "s", AUTH_SECRET: "a".repeat(32), ADMIN_NOTIFICATION_EMAIL: undefined } }))
// The AI assistants step (#1742) has its own tests (src/lib/__tests__/mcp-oauth-store.test.ts).
vi.mock("@/lib/mcp-oauth-store", () => ({ pruneMcpAuthorisations: vi.fn(async () => ({ codes: 0, tokens: 0, logs: 0 })) }))
vi.mock("@/lib/operator-alerts", () => ({ notifyOperator: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/lib/job-runs", () => ({ recordJobRun: (_: string, fn: () => unknown) => fn(), loadJobRuns: vi.fn().mockResolvedValue({}) }))
vi.mock("@/lib/token-encryption-job", () => ({ encryptLegacyTokens: vi.fn().mockResolvedValue(null) }))

const run = async () => {
  const { GET } = await import("@/app/api/cron/cleanup/route")
  return GET(new Request("http://localhost/api/cron/cleanup", { headers: { authorization: "Bearer s" } }))
}

beforeEach(() => {
  vi.clearAllMocks()
  m.orgDeleteMany.mockResolvedValue({ count: 0 })
  m.adminDeleteMany.mockResolvedValue({ count: 0 })
  videoFeedbackDeleteMany.mockResolvedValue({ count: 0 })
  teamNoteDeleteMany.mockResolvedValue({ count: 0 })
  limitHitDeleteMany.mockResolvedValue({ count: 0 })
  m.batchFindMany.mockResolvedValue([])
  m.batchDeleteMany.mockResolvedValue({ count: 0 })
  m.orgLogDeleteMany.mockResolvedValue({ count: 0 })
})

describe("nightly cleanup: each step on its own (#1832)", () => {
  it("goes on after a failing step, and lists it in the summary", async () => {
    // The organisations step fails (a timeout on a large organisation), so does a later one.
    m.orgFindMany.mockRejectedValue(new Error("Transaction already closed: timeout"))
    limitHitDeleteMany.mockRejectedValue(new Error("connection reset"))
    videoFeedbackDeleteMany.mockResolvedValue({ count: 4 })

    const res = await run()
    expect(res.status).toBe(200)
    const body = await res.json()
    // The steps after each failure still ran.
    expect(videoFeedbackDeleteMany).toHaveBeenCalled()
    expect(m.batchFindMany).toHaveBeenCalled()
    expect(body.deleted.videoFeedback).toBe(4)
    expect(body.deleted.organizations).toBe(0)
    expect(body.deleted.limitHits).toBe(0)
    expect(body.failedSteps).toEqual(expect.arrayContaining(["organizations", "abandoned_signup_spaces", "email_limit_hits"]))
  })

  it("lists no failed step on a clean run", async () => {
    m.orgFindMany.mockResolvedValue([])
    const body = await (await run()).json()
    expect(body.failedSteps).toEqual([])
  })
})

describe("nightly cleanup of deactivated organizations", () => {
  it("deletes the organization's admins, active ones included, with it", async () => {
    // The deactivated organisations to delete; the pending-spaces summary (#810) finds none.
    m.orgFindMany.mockImplementation(async ({ where }: { where: { OR?: unknown; admins?: unknown } }) => (where.OR || where.admins ? [] : [{ id: "org-old" }]))
    m.adminFindMany.mockResolvedValue([{ id: "owner-1", organizationId: "org-old" }, { id: "organizer-1", organizationId: "org-old" }])
    m.orgDeleteMany.mockResolvedValue({ count: 1 })
    m.adminDeleteMany.mockResolvedValueOnce({ count: 2 }).mockResolvedValueOnce({ count: 0 })

    const res = await run()
    expect(res.status).toBe(200)
    expect(m.adminFindMany).toHaveBeenCalledWith({ where: { organizationId: { in: ["org-old"] } }, select: { id: true, organizationId: true } })
    // The delete applies the retention condition again.
    expect(m.orgDeleteMany).toHaveBeenCalledWith({ where: { AND: [{ id: { in: ["org-old"] } }, expect.objectContaining({ active: false, suspendedAt: null })] } })
    // No isActive filter: the active owner goes too.
    expect(m.adminDeleteMany.mock.calls[0][0]).toEqual({ where: { id: { in: ["owner-1", "organizer-1"] } } })
    const body = await res.json()
    expect(body.deleted.organizations).toBe(1)
    expect(body.deleted.adminUsers).toBe(2)
  })

  it("touches no admin when no organization is due", async () => {
    m.orgFindMany.mockResolvedValue([])
    await run()
    expect(m.orgDeleteMany).not.toHaveBeenCalled()
    // The front-desk purge reads AdminUser too; step 1's own read of its organisations' admins is
    // the one that must not happen.
    expect(m.adminFindMany).not.toHaveBeenCalledWith({ where: { organizationId: { in: ["org-old"] } }, select: { id: true, organizationId: true } })
  })

  // An organisation reactivated between the cleanup's read and its delete is not deleted, nor its admins, nor counted.
  it("spares an organization reactivated between the read and the delete", async () => {
    m.orgFindMany.mockImplementation(async ({ where }: { where: { OR?: unknown; admins?: unknown; id?: unknown } }) => (where.OR || where.admins ? [] : where.id ? [{ id: "org-old" }] : [{ id: "org-old" }]))
    m.adminFindMany.mockResolvedValue([{ id: "owner-1", organizationId: "org-old" }])
    m.orgDeleteMany.mockResolvedValue({ count: 0 })
    const body = await (await run()).json()
    expect(m.adminDeleteMany.mock.calls.every(([a]) => !JSON.stringify(a).includes("owner-1"))).toBe(true)
    expect(body.deleted.organizations).toBe(0)
  })

  it("also sweeps org accounts orphaned by earlier cleanups, never the super admin", async () => {
    m.orgFindMany.mockResolvedValue([])
    await run()
    const where = m.adminDeleteMany.mock.calls.at(-1)![0].where
    expect(where.OR).toContainEqual({ organizationId: null, role: { not: "super_admin" } })
  })
})

// #810: a sign-up space whose owner never chose a password, deleted with that inactive account.
describe("nightly cleanup of sign-up spaces never activated", () => {
  it("deletes the space and its inactive accounts after RETENTION_DAYS.deactivatedAdmin, and counts it", async () => {
    m.orgFindMany.mockImplementation(async ({ where }: { where: { admins?: unknown } }) => (where.admins ? [{ id: "org-abandoned" }] : []))
    m.orgDeleteMany.mockResolvedValue({ count: 1 })
    const before = Date.now()
    const body = await (await run()).json()

    const where = m.orgFindMany.mock.calls.find(([a]) => a.where.admins)![0].where
    expect(where).toMatchObject({ active: true, suspendedAt: null, publicationApprovedAt: null, outboundEmailApprovedAt: null, admins: { none: { isActive: true } } })
    const { RETENTION_DAYS, DAY_MS } = await import("@/lib/retention")
    expect(before - where.createdAt.lt.getTime()).toBeGreaterThanOrEqual(RETENTION_DAYS.deactivatedAdmin * DAY_MS - 1000)
    expect(m.adminFindMany).toHaveBeenCalledWith({ where: { isActive: false, organizationId: { in: ["org-abandoned"] } }, select: { id: true, organizationId: true } })
    expect(m.orgDeleteMany).toHaveBeenCalledWith({ where: { AND: [{ id: { in: ["org-abandoned"] } }, expect.objectContaining({ admins: { none: expect.anything() } })] } })
    expect(body.deleted.abandonedSignupSpaces).toBe(1)
  })
})

// #646: anonymous video feedback, purged after its retention window (src/lib/retention.ts).
describe("nightly cleanup of video feedback", () => {
  it("deletes the notes between teams older than 90 days, and counts them (#1928)", async () => {
    teamNoteDeleteMany.mockResolvedValue({ count: 3 })
    m.orgFindMany.mockResolvedValue([])
    const body = await (await run()).json()
    const cutoff: Date = teamNoteDeleteMany.mock.calls[0][0].where.createdAt.lt
    expect(Math.abs(Date.now() - cutoff.getTime() - 90 * 86_400_000)).toBeLessThan(5000)
    expect(body.deleted.teamNotes).toBe(3)
  })

  it("deletes the answers older than RETENTION_DAYS.videoFeedback, and counts them", async () => {
    m.orgFindMany.mockResolvedValue([])
    videoFeedbackDeleteMany.mockResolvedValue({ count: 4 })
    const before = Date.now()
    const body = await (await run()).json()
    const cutoff: Date = videoFeedbackDeleteMany.mock.calls[0][0].where.answeredOn.lt
    const { RETENTION_DAYS, DAY_MS } = await import("@/lib/retention")
    expect(before - cutoff.getTime()).toBeGreaterThanOrEqual(RETENTION_DAYS.videoFeedback * DAY_MS - 1000)
    expect(before - cutoff.getTime()).toBeLessThanOrEqual(RETENTION_DAYS.videoFeedback * DAY_MS + 1000)
    expect(body.deleted.videoFeedback).toBe(4)
  })
})

// #1100: sending limits reached, purged after their retention window (src/lib/retention.ts).
describe("nightly cleanup of sending limits reached", () => {
  it("deletes the hours last hit more than RETENTION_DAYS.emailLimitHit ago, and counts them", async () => {
    m.orgFindMany.mockResolvedValue([])
    limitHitDeleteMany.mockResolvedValue({ count: 3 })
    const before = Date.now()
    const body = await (await run()).json()
    const cutoff: Date = limitHitDeleteMany.mock.calls[0][0].where.lastAt.lt
    const { RETENTION_DAYS, DAY_MS } = await import("@/lib/retention")
    expect(before - cutoff.getTime()).toBeGreaterThanOrEqual(RETENTION_DAYS.emailLimitHit * DAY_MS - 1000)
    expect(before - cutoff.getTime()).toBeLessThanOrEqual(RETENTION_DAYS.emailLimitHit * DAY_MS + 1000)
    expect(body.deleted.limitHits).toBe(3)
  })
})

// #1101: batches of emails are kept 3 years, then deleted with their organisation log entry.
describe("nightly cleanup of batches of emails", () => {
  it("deletes the batches older than RETENTION_DAYS.sendBatch and their log entries, and counts them", async () => {
    m.orgFindMany.mockResolvedValue([])
    m.batchFindMany.mockResolvedValue([{ id: "b1" }, { id: "b2" }])
    m.batchDeleteMany.mockResolvedValue({ count: 2 })
    const before = Date.now()
    const body = await (await run()).json()
    const cutoff: Date = m.batchFindMany.mock.calls[0][0].where.createdAt.lt
    const { RETENTION_DAYS, DAY_MS } = await import("@/lib/retention")
    expect(before - cutoff.getTime()).toBeGreaterThanOrEqual(RETENTION_DAYS.sendBatch * DAY_MS - 1000)
    expect(before - cutoff.getTime()).toBeLessThanOrEqual(RETENTION_DAYS.sendBatch * DAY_MS + 1000)
    expect(m.orgLogDeleteMany).toHaveBeenCalledWith({ where: { entityType: "SendBatch", entityId: { in: ["b1", "b2"] } } })
    expect(m.batchDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ["b1", "b2"] } } })
    expect(body.deleted.sendBatches).toBe(2)
  })
})
