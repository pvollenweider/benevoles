import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { randomBytes } from "crypto"

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  update: vi.fn(),
  // The final write of a delivery, fenced by its claim (#1846).
  finish: vi.fn(),
  create: vi.fn(),
  createMany: vi.fn(),
  findUniqueOrThrowByKey: vi.fn(),
  count: vi.fn(),
  findFirst: vi.fn(),
  sendNotification: vi.fn(),
  after: vi.fn(),
  reported: vi.fn(),
  volunteerFindUnique: vi.fn(),
  volunteerFindFirst: vi.fn(),
  volunteerUpdateMany: vi.fn(),
  registrationFindUnique: vi.fn(),
  leaderFindUnique: vi.fn(),
  adminFindUnique: vi.fn(),
  queryRaw: vi.fn(),
  emailLimitHitUpsert: vi.fn(),
}))
vi.mock("../prisma", () => ({
  prisma: {
    volunteer: { findUnique: m.volunteerFindUnique, findFirst: m.volunteerFindFirst, updateMany: m.volunteerUpdateMany },
    registration: { findUnique: m.registrationFindUnique },
    sectorLeader: { findUnique: m.leaderFindUnique },
    adminUser: { findUnique: m.adminFindUnique },
    notificationOutbox: {
      findMany: m.findMany, updateMany: (args: { where?: { status?: string }; data?: { status?: string } }) => (args.where?.status === "sending" && args.data?.status !== "sending" ? m.finish(args) : m.updateMany(args)), update: m.update, create: m.create,
      createMany: m.createMany, count: m.count, findFirst: m.findFirst,
      // By id during delivery, by dedupeKey when enqueuing.
      findUniqueOrThrow: (args: { where: { id?: string; dedupeKey?: string } }) =>
        args.where.dedupeKey ? m.findUniqueOrThrowByKey(args) : m.findUniqueOrThrow(args),
    },
    emailLimitHit: { upsert: m.emailLimitHitUpsert },
    $queryRaw: m.queryRaw,
  },
}))
vi.mock("../notifications/index", () => ({ sendNotification: m.sendNotification }))
vi.mock("../env", () => ({ env: {} })) // notification-helpers, for the invitation payload (#1105)
vi.mock("next/server", () => ({ after: m.after }))
vi.mock("../report-error", () => ({ reportError: (ctx: string) => (e: unknown) => m.reported(ctx, e) }))

import { backoffMs, collectNotifications, isRecipientDataFailure, deliverAfterResponse, deliverOutbox, deliverOutboxWithin, enqueueNotifications, MAX_ATTEMPTS, openPayload, outboxHealth, outboxMessageId, sealPayload } from "../notifications/outbox"
import { hourStart } from "../notifications/limit-hits"

const payload = { kind: "registration_confirmation" as const, recipient: { email: "a@x.com" }, data: {} }
const now = new Date("2030-01-01T12:00:00Z")

beforeEach(() => {
  for (const fn of Object.values(m)) fn.mockReset()
  m.updateMany.mockResolvedValue({ count: 1 })
  m.finish.mockReset().mockResolvedValue({ count: 1 })
  m.findMany.mockResolvedValue([{ id: "n1", status: "pending", claimedAt: null }])
  m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, payload })
  m.queryRaw.mockResolvedValue([{ countedThisHour: true }])
  m.emailLimitHitUpsert.mockResolvedValue({})
})

describe("collectNotifications / enqueueNotifications / deliverAfterResponse", () => {
  it("collects payloads instead of sending them", async () => {
    const c = collectNotifications()
    expect(await c.send(payload)).toEqual({ ok: true })
    expect(c.payloads).toEqual([payload])
    expect(m.sendNotification).not.toHaveBeenCalled()
  })

  it("stores the notifications, then delivery is scheduled after the response", async () => {
    m.create.mockResolvedValueOnce({ id: "n1" }).mockResolvedValueOnce({ id: "n2" })
    const ids = await enqueueNotifications([payload, payload])
    expect(ids).toEqual(["n1", "n2"])
    expect(m.create).toHaveBeenCalledTimes(2)
    expect(m.after).not.toHaveBeenCalled() // storing doesn't deliver
    deliverAfterResponse(ids)
    expect(m.after).toHaveBeenCalledOnce()
    expect(m.sendNotification).not.toHaveBeenCalled() // not inline
  })

  it("stores through the client it is given (a transaction's), not the global one (#352)", async () => {
    const txCreate = vi.fn().mockResolvedValue({ id: "t1" })
    const tx = { notificationOutbox: { create: txCreate, createMany: vi.fn(), findUniqueOrThrow: vi.fn() } }
    expect(await enqueueNotifications([payload], tx)).toEqual(["t1"])
    expect(txCreate).toHaveBeenCalledOnce()
    expect(m.create).not.toHaveBeenCalled()
  })

  it("stores the organization on the row, from the payload or from the caller (#382)", async () => {
    m.create.mockResolvedValue({ id: "n1" })
    await enqueueNotifications([{ ...payload, organizationId: "org-p" }], undefined, { organizationId: "org-c" })
    expect(m.create).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: "org-p" }) }))
    await enqueueNotifications([payload], undefined, { organizationId: "org-c" })
    expect(m.create).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: "org-c" }) }))
    await enqueueNotifications([payload])
    expect(m.create).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: null }) }))
  })

  it("issues and attaches the organisation-wide link to a general email at enqueue (#1429, lot B)", async () => {
    m.create.mockResolvedValue({ id: "n1" })
    m.volunteerFindFirst.mockImplementation(async (args: { select: Record<string, unknown> }) =>
      "organization" in args.select
        ? { organization: { name: "Rhône Rocks" } }
        : { orgLinkTokenHash: null, orgLinkTokenEnc: null, orgLinkTokenLegacy: null, orgLinkIssuedAt: null })
    m.volunteerUpdateMany.mockResolvedValue({ count: 1 })
    await enqueueNotifications([{
      kind: "registration_confirmation",
      recipient: { email: "julie@example.com", name: "Julie Martin" },
      volunteerId: "vol-1",
      organizationId: "org-1",
      data: { volunteerName: "Julie Martin", eventTitle: "Festival", shifts: [] },
    }])
    const stored = openPayload((m.create.mock.calls[0][0] as { data: { payload: unknown } }).data.payload)
    expect(stored.data.orgToken).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(stored.data.organizationName).toBe("Rhône Rocks")
    expect(m.volunteerUpdateMany).toHaveBeenCalledOnce()
  })

  it("doesn't store a notification whose recipient has no email: it could never be delivered", async () => {
    m.create.mockResolvedValue({ id: "n1" })
    m.createMany.mockResolvedValue({ count: 1 })
    m.findUniqueOrThrowByKey.mockResolvedValue({ id: "k1" })
    const ids = await enqueueNotifications([
      { ...payload, recipient: { email: null } },
      { ...payload, recipient: { email: "   " } },
      { ...payload, recipient: { email: null }, dedupeKey: "shift_cancelled:r1" },
      payload,
    ])
    expect(ids).toEqual(["n1"])
    expect(m.create).toHaveBeenCalledOnce()
    expect(m.createMany).not.toHaveBeenCalled()
  })

  it("schedules nothing for an empty batch", () => {
    deliverAfterResponse([])
    expect(m.after).not.toHaveBeenCalled()
  })
})

describe("deliverOutbox", () => {
  it("claims, sends and marks as sent", async () => {
    m.sendNotification.mockResolvedValue({ ok: true })
    expect(await deliverOutbox({ now })).toEqual({ sent: 1, retried: 0, failed: 0, cancelled: 0, held: 0 })
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { id: "n1", status: "pending", claimedAt: null },
      data: { status: "sending", claimedAt: now },
    })
    expect(m.finish).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "sent" }) }))
  })

  it("skips a row another delivery claimed first (never sends twice)", async () => {
    m.updateMany.mockResolvedValue({ count: 0 })
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 0, failed: 0, cancelled: 0, held: 0 })
    expect(m.sendNotification).not.toHaveBeenCalled()
  })

  it("schedules a retry with backoff on failure", async () => {
    m.sendNotification.mockResolvedValue({ ok: false, reason: "smtp down" })
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 1, failed: 0, cancelled: 0, held: 0 })
    expect(m.finish).toHaveBeenCalledWith({
      where: { id: "n1", status: "sending", claimedAt: now },
      data: expect.objectContaining({
        status: "pending", attempts: 1, lastError: "smtp down", claimedAt: null,
        nextAttemptAt: new Date(now.getTime() + backoffMs(1)),
      }),
    })
  })

  // #598: a permanent SMTP rejection (5xx) can't be fixed by waiting — stop at once instead of
  // spending ~2.5h of backoff (MAX_ATTEMPTS) on a retry that can't succeed.
  it("stops retrying at once on a permanent rejection, even on the first attempt", async () => {
    m.sendNotification.mockResolvedValue({ ok: false, reason: "smtp:rejected_permanent:mailbox_unknown:550:5.1.1", permanent: true })
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 0, failed: 1, cancelled: 0, held: 0 })
    expect(m.finish).toHaveBeenCalledWith({
      where: { id: "n1", status: "sending", claimedAt: now },
      data: expect.objectContaining({ status: "failed", attempts: 1, lastError: "smtp:rejected_permanent:mailbox_unknown:550:5.1.1" }),
    })
  })

  // Sentry 154728595: a member's address on a domain that doesn't exist is their data, not an
  // application error. The row fails exactly as before, a warning is logged, nothing goes to Sentry.
  it("a nonexistent recipient address (550 5.1.2) fails the row without reporting it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    m.sendNotification.mockResolvedValue({ ok: false, reason: "smtp:rejected_permanent:domain_not_found:550:5.1.2", permanent: true, recipientRejected: true })
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 0, failed: 1, cancelled: 0, held: 0 })
    expect(m.finish).toHaveBeenCalledWith({
      where: { id: "n1", status: "sending", claimedAt: now },
      data: expect.objectContaining({ status: "failed", attempts: 1, lastError: "smtp:rejected_permanent:domain_not_found:550:5.1.2" }),
    })
    expect(m.reported).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledOnce()
    const line = String(warn.mock.calls[0][0])
    expect(line).toContain("outbox.gave_up.registration_confirmation")
    expect(line).toContain("5.1.2")
    expect(line).not.toContain("a@x.com")
    warn.mockRestore()
  })

  it("any other permanent rejection is still reported (5.7.1, or permanent without the recipient flag)", async () => {
    m.sendNotification.mockResolvedValueOnce({ ok: false, reason: "smtp:rejected_permanent:policy_rejected:550:5.7.1", permanent: true })
    await deliverOutbox({ now })
    expect(m.reported).toHaveBeenCalledWith("outbox.gave_up.registration_confirmation", expect.any(Error))
    m.reported.mockReset()
    // The flag alone, without permanent, isn't enough either: that row is retried, not given up.
    m.sendNotification.mockResolvedValueOnce({ ok: false, reason: "smtp:failed_temporary:other:-:-", recipientRejected: true })
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 1, failed: 0, cancelled: 0, held: 0 })
    expect(m.reported).not.toHaveBeenCalled()
  })

  // Sentry 159916088 (2026-11-13): a domain that never resolved stays « temporary » by its code
  // (450 4.1.2), so the row is retried, then gives up at its last attempt. That is a mistyped
  // address too, the same reading as the health page's: failed as before, warned, not reported.
  it("does not report a domain still not found at the last attempt (450 4.1.2)", async () => {
    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: MAX_ATTEMPTS - 1, payload })
    m.sendNotification.mockResolvedValue({ ok: false, reason: "smtp:failed_temporary:domain_not_found:450:4.1.2" })
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 0, failed: 1, cancelled: 0, held: 0 })
      expect(m.reported).not.toHaveBeenCalled()
      expect(String(warn.mock.calls[0][0])).toContain("outbox.gave_up.registration_confirmation")
    } finally {
      warn.mockRestore()
    }
  })

  it("retries that same refusal before the last attempt, without reporting it", async () => {
    m.sendNotification.mockResolvedValue({ ok: false, reason: "smtp:failed_temporary:domain_not_found:450:4.1.2" })
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 1, failed: 0, cancelled: 0, held: 0 })
    expect(m.reported).not.toHaveBeenCalled()
  })

  it("still reports another temporary refusal that gave up: a relay or a timeout is ours to look at", async () => {
    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: MAX_ATTEMPTS - 1, payload })
    m.sendNotification.mockResolvedValue({ ok: false, reason: "smtp:failed_temporary:other:451:4.3.0" })
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 0, failed: 1, cancelled: 0, held: 0 })
    expect(m.reported).toHaveBeenCalledWith("outbox.gave_up.registration_confirmation", expect.any(Error))
  })

  it("isRecipientDataFailure needs both permanent and the recipient flag", () => {
    expect(isRecipientDataFailure({ permanent: true, recipientRejected: true })).toBe(true)
    expect(isRecipientDataFailure({ permanent: true })).toBe(false)
    expect(isRecipientDataFailure({ recipientRejected: true })).toBe(false)
    expect(isRecipientDataFailure({ permanent: false, recipientRejected: true })).toBe(false)
  })

  it("treats a thrown error as a failed attempt", async () => {
    m.sendNotification.mockRejectedValue(new Error("boom"))
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 1, failed: 0, cancelled: 0, held: 0 })
  })

  it("gives up after MAX_ATTEMPTS and reports it", async () => {
    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: MAX_ATTEMPTS - 1, payload })
    m.sendNotification.mockResolvedValue({ ok: false, reason: "smtp down" })
    expect(await deliverOutbox({ now })).toEqual({ sent: 0, retried: 0, failed: 1, cancelled: 0, held: 0 })
    expect(m.finish).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "failed" }) }))
    expect(m.reported).toHaveBeenCalledWith("outbox.gave_up.registration_confirmation", expect.any(Error))
  })

  it("only picks due rows, plus stale claims left by a crashed delivery", async () => {
    m.findMany.mockResolvedValue([])
    await deliverOutbox({ now, ids: ["n1"] })
    expect(m.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: { in: ["n1"] },
        OR: [
          { status: "pending", nextAttemptAt: { lte: now } },
          { status: "sending", claimedAt: { lt: new Date(now.getTime() - 15 * 60 * 1000) } },
        ],
      },
    }))
  })

  it("backoff doubles from 5 minutes", () => {
    expect([1, 2, 3].map(backoffMs)).toEqual([5, 10, 20].map((min) => min * 60 * 1000))
  })
})

describe("outbox payload at rest (#290)", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("is stored as is without a key", () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", "")
    expect(sealPayload(payload)).toEqual(payload)
    expect(openPayload(payload)).toEqual(payload)
  })

  it("is stored encrypted with a key (no link or address in clear) and opened back", () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", randomBytes(32).toString("base64"))
    const withLink = { ...payload, data: { editToken: "secret-link-token" } }
    const sealed = sealPayload(withLink)
    expect(JSON.stringify(sealed)).not.toContain("secret-link-token")
    expect(JSON.stringify(sealed)).not.toContain("a@x.com")
    expect(openPayload(sealed)).toEqual(withLink)
  })

  it("delivery decrypts before sending", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", randomBytes(32).toString("base64"))
    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, payload: sealPayload(payload) })
    m.sendNotification.mockResolvedValue({ ok: true })
    await deliverOutbox({ now })
    // organizationId (#814): the row's, for the send-time check; none here, a platform message.
    expect(m.sendNotification).toHaveBeenCalledWith({ ...payload, organizationId: null, messageId: outboxMessageId("n1"), outboxId: "n1" })
  })
})

describe("member invitation through the outbox (#1105)", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("seals the invite token and delivers the invitation email with its personal link", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", randomBytes(32).toString("base64"))
    const { memberInvitePayload } = await import("../notification-helpers")
    const { render } = await import("../notifications/templates")
    const invite = memberInvitePayload({
      to: "m@x.ch", memberName: "Mia", organizationName: "Org", registrantWord: "benevole", eventKind: "benevolat", eventTitle: "Fête", eventDate: new Date("2030-06-01T00:00:00Z"),
      eventLocation: null, orgSlug: "org", eventSlug: "fete", message: null, token: "clear-invite-token", volunteerId: "vol-1", organizationId: "org-a",
    }, "member_invite:inv-1:1")
    const { dedupeKey, ...stored } = invite
    expect(dedupeKey).toBe("member_invite:inv-1:1")
    const sealed = sealPayload(stored)
    expect(JSON.stringify(sealed)).not.toContain("clear-invite-token")
    expect(JSON.stringify(sealed)).not.toContain("m@x.ch")

    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, organizationId: "org-a", payload: sealed })
    m.sendNotification.mockResolvedValue({ ok: true })
    m.volunteerFindUnique.mockResolvedValue({ email: "M@x.ch" }) // same address, any case
    await deliverOutbox({ now })
    const sent = m.sendNotification.mock.calls.at(-1)![0]
    expect(sent).toMatchObject({ kind: "member_invite", organizationId: "org-a", volunteerId: "vol-1", outboxId: "n1" })
    expect(render(sent).html).toContain("token=clear-invite-token")
  })

  it("cancels a queued invitation or manual reminder whose member's address changed meanwhile, never sends it", async () => {
    for (const kind of ["member_invite", "manual_reminder"] as const) {
      m.sendNotification.mockReset()
      m.finish.mockReset()
      m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, organizationId: "org-a", payload: { kind, volunteerId: "vol-1", recipient: { email: "typo@x.ch" }, data: {} } })
      m.volunteerFindUnique.mockResolvedValue({ email: "right@x.ch" })
      const res = await deliverOutbox({ now })
      expect(res).toMatchObject({ cancelled: 1, sent: 0 })
      expect(m.sendNotification).not.toHaveBeenCalled()
      expect(m.finish).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "cancelled", lastError: "member_address_changed" }) }))
    }
  })

  it("checks every email to a member, not only invitations and reminders", async () => {
    for (const kind of ["targeted_message", "registration_link_resend", "registration_confirmation", "waitlist_offered", "shift_modified"] as const) {
      m.sendNotification.mockReset().mockResolvedValue({ ok: true })
      m.finish.mockReset()
      m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, payload: { kind, volunteerId: "vol-1", recipient: { email: "a@x.ch" }, data: { editToken: "t" } } })
      m.volunteerFindUnique.mockResolvedValue({ email: "a@x.ch" })
      expect(await deliverOutbox({ now })).toMatchObject({ sent: 1 })
      m.volunteerFindUnique.mockResolvedValue({ email: "corrected@x.ch" })
      expect(await deliverOutbox({ now })).toMatchObject({ cancelled: 1, sent: 0 })
      expect(m.sendNotification).toHaveBeenCalledOnce()
    }
  })

  it("an invitation held over a sending limit stays pending, never failed", async () => {
    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, organizationId: "org-a", payload: { kind: "member_invite", recipient: { email: "m@x.ch" }, data: {} } })
    m.sendNotification.mockResolvedValue({ ok: false, reason: "limit:org_per_minute", held: true, retryAfterMs: 30_000 })
    const res = await deliverOutbox({ now })
    expect(res).toMatchObject({ held: 1, failed: 0 })
    expect(m.queryRaw).toHaveBeenCalledOnce()
    expect(m.finish).not.toHaveBeenCalled()
  })

  it("writes a sending-limit hold, its markers and its deadline in one fenced statement (#1139)", async () => {
    m.findUniqueOrThrow.mockResolvedValue({
      id: "n1", attempts: 0, payload, organizationId: "org-a", firstHeldAt: null, lastHeldAt: null, deliveryNotBefore: null,
    })
    m.sendNotification.mockResolvedValue({ ok: false, reason: "limit:org_per_minute", held: true, retryAfterMs: 30_000 })
    expect(await deliverOutbox({ now })).toMatchObject({ held: 1 })
    // The rescheduler can never see a pending row without its hold: one statement carries them all.
    expect(m.finish).not.toHaveBeenCalled()
    expect(m.queryRaw).toHaveBeenCalledOnce()
    const [strings, ...values] = m.queryRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]]
    const sql = strings.join("?")
    // Fenced by the claim marker this worker wrote: a reclaimed row is never overwritten.
    expect(sql).toContain('UPDATE "NotificationOutbox"')
    expect(sql).toContain('o."claimedAt" = ?')
    // The hour is decided from the row's own previous lastHeldAt, in the statement.
    expect(sql).toContain('p."lastHeldAt" < ?')
    expect(sql).toContain("RETURNING")
    expect(values).toContain("n1")
    expect(values).toContain(now.toISOString()) // claim marker, and the new hold marker
    expect(values).toContain(hourStart(now).toISOString())
  })

  it("records the limit hit only when the fenced update applied and had not been held this hour", async () => {
    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, payload, organizationId: "org-a", lastHeldAt: null })
    m.sendNotification.mockResolvedValue({ ok: false, reason: "limit:org_per_minute", held: true, retryAfterMs: 30_000, limit: "org_per_minute" })
    expect(await deliverOutbox({ now })).toMatchObject({ held: 1 })
    expect(m.emailLimitHitUpsert).toHaveBeenCalledOnce()

    m.queryRaw.mockResolvedValue([{ countedThisHour: false }])
    m.emailLimitHitUpsert.mockClear()
    expect(await deliverOutbox({ now })).toMatchObject({ held: 1 })
    expect(m.emailLimitHitUpsert).not.toHaveBeenCalled()
  })

  it("a worker whose claim was reclaimed writes no hold and counts no hit", async () => {
    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, payload, organizationId: "org-a", lastHeldAt: null })
    m.sendNotification.mockResolvedValue({ ok: false, reason: "limit:org_per_minute", held: true, retryAfterMs: 30_000 })
    m.queryRaw.mockResolvedValue([])
    expect(await deliverOutbox({ now })).toMatchObject({ held: 0 })
    expect(m.emailLimitHitUpsert).not.toHaveBeenCalled()
  })
})

describe("a delivery's writes are fenced by its own claim (#1846)", () => {
  it("a worker whose claim was taken over leaves the row to the newer one", async () => {
    m.sendNotification.mockResolvedValue({ ok: false, reason: "smtp down" })
    m.finish.mockResolvedValue({ count: 0 })
    await deliverOutbox({ now })
    // The failure is written only where the row is still « sending » under this claim.
    expect(m.finish).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "n1", status: "sending", claimedAt: now }, data: expect.objectContaining({ status: "pending" }) }))
    expect(m.update).not.toHaveBeenCalled()
  })

  it("without a given time, each row is claimed when it is claimed, not when the run started", async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date("2026-12-19T10:00:00Z"))
      m.findMany.mockResolvedValue([{ id: "n1", status: "pending", claimedAt: null }, { id: "n2", status: "pending", claimedAt: null }])
      m.sendNotification.mockImplementation(async () => { vi.setSystemTime(new Date(Date.now() + 14 * 60_000)); return { ok: true } })
      await deliverOutbox()
      const claims = m.updateMany.mock.calls.map((c) => (c[0] as { data: { claimedAt: Date } }).data.claimedAt.toISOString())
      expect(claims).toEqual(["2026-12-19T10:00:00.000Z", "2026-12-19T10:14:00.000Z"])
      // Each final write names the claim it made.
      const fences = m.finish.mock.calls.map((c) => (c[0] as { where: { claimedAt: Date } }).where.claimedAt.toISOString())
      expect(fences).toEqual(claims)
    } finally {
      vi.useRealTimers()
    }
  })

  it("takes every row of a send just queued, not the first hundred", async () => {
    const ids = Array.from({ length: 250 }, (_, i) => `n${i}`)
    m.findMany.mockResolvedValue([])
    await deliverOutbox({ ids, now })
    expect(m.findMany.mock.calls[0][0]).toMatchObject({ take: 250 })
    await deliverOutbox({ now })
    expect(m.findMany.mock.calls[1][0]).toMatchObject({ take: 100 })
  })
})

describe("deliverOutboxWithin (#1846)", () => {
  it("delivers batch after batch until a batch is not full", async () => {
    const batch = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, status: "pending", claimedAt: null }))
    m.findMany.mockResolvedValueOnce(batch(100)).mockResolvedValueOnce(batch(100)).mockResolvedValueOnce(batch(30))
    m.sendNotification.mockResolvedValue({ ok: true })
    expect(await deliverOutboxWithin(60_000)).toMatchObject({ sent: 230, batches: 3 })
  })

  it("stops once the time budget is spent, the next run takes over", async () => {
    const batch = Array.from({ length: 100 }, (_, i) => ({ id: `n${i}`, status: "pending", claimedAt: null }))
    m.findMany.mockResolvedValue(batch)
    m.sendNotification.mockResolvedValue({ ok: true })
    let t = 0
    const clock = () => (t += 30_000)
    expect(await deliverOutboxWithin(60_000, clock)).toMatchObject({ batches: 2, sent: 200 })
  })
})

describe("recipient checked right before the send: links revoked since the email was queued", () => {
  const deliver = async (payload: Record<string, unknown>) => {
    m.sendNotification.mockReset().mockResolvedValue({ ok: true })
    m.finish.mockReset()
    m.findUniqueOrThrow.mockResolvedValue({ id: "n1", attempts: 0, organizationId: "org-a", payload })
    const res = await deliverOutbox({ now })
    const lastError = m.finish.mock.calls.at(-1)?.[0]?.data?.lastError
    return { ...res, lastError }
  }

  it("a personal link without a member id: cancelled when the link's member has another address or the link no longer exists", async () => {
    const payload = { kind: "registration_link_resend", recipient: { email: "old@x.ch" }, data: { editToken: "tok" } }
    m.registrationFindUnique.mockResolvedValue({ volunteer: { email: "new@x.ch" } })
    expect(await deliver(payload)).toMatchObject({ cancelled: 1, lastError: "member_address_changed" })
    m.registrationFindUnique.mockResolvedValue({ volunteer: { email: "OLD@x.ch" } })
    expect(await deliver(payload)).toMatchObject({ sent: 1 })
    m.registrationFindUnique.mockResolvedValue(null)
    expect(await deliver(payload)).toMatchObject({ cancelled: 1, lastError: "personal_link_revoked" })
  })

  it("a sector leader email: cancelled once the leader is gone or has another address", async () => {
    const payload = { kind: "sector_leader_new_signup", recipient: { email: "lead@x.ch" }, data: { token: "lt" } }
    m.leaderFindUnique.mockResolvedValue({ email: "lead@x.ch" })
    expect(await deliver(payload)).toMatchObject({ sent: 1 })
    m.leaderFindUnique.mockResolvedValue(null)
    expect(await deliver(payload)).toMatchObject({ cancelled: 1, lastError: "leader_link_revoked" })
    m.leaderFindUnique.mockResolvedValue({ email: "someone-else@x.ch" })
    expect(await deliver(payload)).toMatchObject({ cancelled: 1, lastError: "leader_link_revoked" })
  })

  it("an account link: sent only while it is still the account's link, for this address", async () => {
    const payload = { kind: "password_reset", recipient: { email: "admin@x.ch" }, data: { resetUrl: "https://app.test/admin/reset-password?token=abc" } }
    m.adminFindUnique.mockResolvedValue({ email: "admin@x.ch" })
    expect(await deliver(payload)).toMatchObject({ sent: 1 })
    const { hashToken } = await import("../token-hash")
    expect(m.adminFindUnique).toHaveBeenLastCalledWith({ where: { passwordResetTokenHash: hashToken("abc") }, select: { email: true } })
    // Replaced by a newer request, revoked by a password change: no account holds it any more.
    m.adminFindUnique.mockResolvedValue(null)
    expect(await deliver(payload)).toMatchObject({ cancelled: 1, lastError: "account_link_revoked" })
    // The account's address changed since.
    m.adminFindUnique.mockResolvedValue({ email: "new-admin@x.ch" })
    expect(await deliver(payload)).toMatchObject({ cancelled: 1, lastError: "account_link_revoked" })
  })

  it("organiser and platform emails are not looked up", async () => {
    m.volunteerFindUnique.mockReset(); m.registrationFindUnique.mockReset(); m.leaderFindUnique.mockReset(); m.adminFindUnique.mockReset()
    expect(await deliver({ kind: "admin_notification", recipient: { email: "admin@x.ch" }, data: { volunteerName: "A" } })).toMatchObject({ sent: 1 })
    expect(await deliver({ kind: "release_available", recipient: { email: "sa@x.ch" }, data: {} })).toMatchObject({ sent: 1 })
    for (const fn of [m.volunteerFindUnique, m.registrationFindUnique, m.leaderFindUnique, m.adminFindUnique]) expect(fn).not.toHaveBeenCalled()
  })

  it("a failed lookup is an ordinary failed attempt, retried, never a send", async () => {
    m.volunteerFindUnique.mockRejectedValue(new Error("db down"))
    expect(await deliver({ kind: "targeted_message", volunteerId: "vol-1", recipient: { email: "a@x.ch" }, data: {} })).toMatchObject({ retried: 1, sent: 0 })
    expect(m.sendNotification).not.toHaveBeenCalled()
  })
})

describe("idempotency (#315)", () => {
  it("a payload with a dedupeKey is stored once; an already-known key isn't delivered again", async () => {
    m.createMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
    m.findUniqueOrThrowByKey.mockResolvedValue({ id: "n-key" })
    const ids = await enqueueNotifications([
      { ...payload, dedupeKey: "registration_confirmation:r1:a@x.com" },
      { ...payload, dedupeKey: "registration_confirmation:r1:a@x.com" },
    ])
    expect(ids).toEqual(["n-key"])
    expect(m.createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }))
    // The key isn't part of the stored payload.
    expect(JSON.stringify(m.createMany.mock.calls[0][0].data[0].payload)).not.toContain("dedupeKey")
  })

  it("payloads without a key are always stored", async () => {
    m.create.mockResolvedValue({ id: "n-plain" })
    expect(await enqueueNotifications([payload, payload])).toEqual(["n-plain", "n-plain"])
    expect(m.createMany).not.toHaveBeenCalled()
  })

  it("each row is sent with a stable Message-ID", async () => {
    m.sendNotification.mockResolvedValue({ ok: true })
    await deliverOutbox({ now })
    expect(m.sendNotification).toHaveBeenCalledWith(expect.objectContaining({ messageId: outboxMessageId("n1") }))
    expect(outboxMessageId("n1")).toMatch(/^<outbox-n1@[^>]+>$/)
  })
})

describe("outboxHealth (#316)", () => {
  it("healthy when nothing failed, nothing stuck", async () => {
    m.findMany.mockResolvedValue([])
    m.count.mockResolvedValue(0)
    m.findFirst.mockResolvedValue({ nextAttemptAt: new Date(now.getTime() - 5 * 60000) })
    expect(await outboxHealth(now)).toEqual({
      failedLastDay: 0, recipientFailuresLastDay: 0, otherFailuresLastDay: 0, oldestPendingMinutes: 5, staleClaims: 0, healthy: true, stuck: false,
    })
  })

  it("unhealthy on another failure, a stale claim, or a pending row older than 2 h", async () => {
    m.findMany.mockResolvedValue([{ lastError: "smtp:rejected_permanent:policy_rejected:550:5.7.1" }])
    m.count.mockResolvedValue(0)
    m.findFirst.mockResolvedValue(null)
    expect(await outboxHealth(now)).toMatchObject({ recipientFailuresLastDay: 0, otherFailuresLastDay: 1, healthy: false, stuck: false })

    m.findMany.mockResolvedValue([])
    m.count.mockResolvedValue(0)
    m.findFirst.mockResolvedValue({ nextAttemptAt: new Date(now.getTime() - 3 * 60 * 60000) })
    expect(await outboxHealth(now)).toMatchObject({ oldestPendingMinutes: 180, healthy: false, stuck: true })

    m.findMany.mockResolvedValue([])
    m.count.mockResolvedValue(2)
    m.findFirst.mockResolvedValue(null)
    expect(await outboxHealth(now)).toMatchObject({ staleClaims: 2, healthy: false, stuck: true })
  })

  it("does not count an email waiting for its scheduled retry as late (regression 2026-11-10)", async () => {
    m.findMany.mockResolvedValue([])
    m.count.mockResolvedValue(0)
    m.findFirst.mockResolvedValue(null)
    expect(await outboxHealth(now)).toMatchObject({ oldestPendingMinutes: null, healthy: true, stuck: false })
    // Only rows already due are read, oldest due first.
    const args = m.findFirst.mock.calls.at(-1)![0]
    expect(args.where).toMatchObject({ status: { in: ["pending", "sending"] }, nextAttemptAt: { lte: now } })
    expect(args.orderBy).toEqual({ nextAttemptAt: "asc" })
  })

  // Regression: one row that gave up (already reported when it failed) made the hourly cron alert
  // « Notification outbox unhealthy » every hour for a day. Unhealthy for the health page, not stuck.
  it("a row that gave up for another reason, with nothing pending, is unhealthy but not stuck: no hourly alert", async () => {
    m.findMany.mockResolvedValue([{ lastError: "smtp:rejected_permanent:relay_error:550:5.0.0" }])
    m.count.mockResolvedValue(0)
    m.findFirst.mockResolvedValue(null)
    expect(await outboxHealth(now)).toEqual({
      failedLastDay: 1, recipientFailuresLastDay: 0, otherFailuresLastDay: 1, oldestPendingMinutes: null, staleClaims: 0, healthy: false, stuck: false,
    })
  })

  // A mistyped or unknown address says nothing about the platform. Healthy for the queue,
  // and not stuck, so the hourly Sentry alert doesn't fire for it either.
  it("recipient-address failures alone stay healthy and not stuck", async () => {
    m.findMany.mockResolvedValue([
      { lastError: "smtp:rejected_permanent:mailbox_unknown:550:5.1.1" },
      { lastError: "smtp:rejected_permanent:mailbox_disabled:550:5.2.1" },
      { lastError: "smtp:rejected_permanent:domain_not_found:550:5.1.2" },
    ])
    m.count.mockResolvedValue(0)
    m.findFirst.mockResolvedValue(null)
    expect(await outboxHealth(now)).toEqual({
      failedLastDay: 3, recipientFailuresLastDay: 3, otherFailuresLastDay: 0, oldestPendingMinutes: null, staleClaims: 0, healthy: true, stuck: false,
    })
  })

  it("counts both groups when recipient-address and other failures are mixed", async () => {
    m.findMany.mockResolvedValue([
      { lastError: "smtp:rejected_permanent:domain_not_found:550:5.1.2" },
      { lastError: "smtp:rejected_permanent:mailbox_unknown:550:5.1.1" },
      { lastError: "smtp:rejected_permanent:policy_rejected:550:5.7.1" },
    ])
    m.count.mockResolvedValue(0)
    m.findFirst.mockResolvedValue(null)
    expect(await outboxHealth(now)).toMatchObject({
      failedLastDay: 3, recipientFailuresLastDay: 2, otherFailuresLastDay: 1, healthy: false, stuck: false,
    })
  })
})
