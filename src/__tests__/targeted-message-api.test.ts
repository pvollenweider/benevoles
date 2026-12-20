import { describe, it, expect, vi, beforeEach } from "vitest"
import { addressHash } from "@/lib/notifications/smtp-outcome"

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))

const logEvent = vi.hoisted(() => vi.fn().mockResolvedValue("log-1"))
vi.mock("@/lib/event-log", () => ({ logEvent, adminActor: () => ({ type: "admin", id: "adm-1" }) }))

const enqueueNotifications = vi.hoisted(() => vi.fn().mockResolvedValue(["row-1", "row-2"]))
const deliverAfterResponse = vi.hoisted(() => vi.fn())
vi.mock("@/lib/notifications/outbox", () => ({ enqueueNotifications, enqueueBatch: enqueueNotifications, deliverAfterResponse }))

const rateLimit = vi.hoisted(() => vi.fn().mockResolvedValue({ ok: true, remaining: 1, retryAfter: 0 }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit }))
vi.mock("@/lib/token-vault", () => ({ registrationToken: { reveal: (r: { id: string }) => `tok-${r.id}` }, linkToken: { reveal: (r: { tokenLegacy: string }) => r.tokenLegacy } }))
const push = vi.hoisted(() => ({ pushDeviceCount: vi.fn().mockResolvedValue(0), sendTargetedPush: vi.fn().mockResolvedValue({ sent: 0, failed: 0, removed: 0 }) }))
vi.mock("@/lib/push", () => push)
const afterCallbacks = vi.hoisted(() => [] as (() => unknown)[])
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => { afterCallbacks.push(fn) } }))
const deliveryOutcomeFindMany = vi.hoisted(() => vi.fn().mockResolvedValue([]))
vi.mock("@/lib/prisma", () => ({ prisma: { deliveryOutcome: { findMany: deliveryOutcomeFindMany } } }))
vi.mock("@/lib/env", () => ({ env: { AUTH_SECRET: "a".repeat(32) } }))

const shift = (id: string, roleName: string, over: Partial<{ label: string; startTime: string }> = {}) => ({
  id, roleName, label: over.label ?? roleName, date: new Date("2026-07-04T00:00:00Z"), startTime: over.startTime ?? "10:00", endTime: "12:00",
})
const regs = [
  { id: "r1", volunteerId: "alice", shiftId: "bar1", status: "active", volunteer: { firstName: "Alice", lastName: "A", email: "alice@x.ch" }, shift: shift("bar1", "Bar") },
  { id: "r2", volunteerId: "alice", shiftId: "bar2", status: "active", volunteer: { firstName: "Alice", lastName: "A", email: "alice@x.ch" }, shift: shift("bar2", "Bar", { label: "Bar soir", startTime: "18:00" }) },
  { id: "r3", volunteerId: "bob", shiftId: "acc1", status: "active", volunteer: { firstName: "Bob", lastName: "B", email: "bob@x.ch" }, shift: shift("acc1", "Accueil") },
  { id: "r4", volunteerId: "carla", shiftId: "bar1", status: "waiting", volunteer: { firstName: "Carla", lastName: "C", email: "carla@x.ch" }, shift: shift("bar1", "Bar") },
]

let db: Record<string, unknown>
const draftDelete = vi.fn()
const historyCreate = vi.fn()

const post = (body: unknown) =>
  new Request("http://localhost/api/admin/events/evt-a/message", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
const params = { params: Promise.resolve({ id: "evt-a" }) }
const base = { subject: "Info de dernière minute", message: "Venez 10 min avant." }

// The options each send transaction was opened with (#1836).
const txOptions: unknown[] = []

describe("POST /api/admin/events/[id]/message", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    enqueueNotifications.mockResolvedValue(["row-1", "row-2"])
    rateLimit.mockResolvedValue({ ok: true, remaining: 1, retryAfter: 0 })
    db = {
      event: { findFirst: vi.fn().mockResolvedValue({ id: "evt-a", title: "Fête", organizationId: "org-a", organization: { name: "Org", slug: "org" } }) },
      shift: { findFirst: vi.fn().mockResolvedValue({ id: "bar1" }) },
      registration: { findMany: vi.fn().mockResolvedValue(regs) },
      // History row and emails in one transaction (#467).
      $transaction: async (fn: (tx: unknown) => unknown, options?: unknown) => { txOptions.push(options); return fn({ targetedMessage: { create: historyCreate }, mcpMessageDraft: { deleteMany: draftDelete } }) },
    }
    historyCreate.mockResolvedValue({ id: "msg-1" })
    draftDelete.mockResolvedValue({ count: 1 })
    requireOrgSessionMock.mockResolvedValue({ db, organizationId: "org-a", session: { user: { id: "adm-1", name: "Léa Admin" } } })
  })

  it("dry run: counts the recipients and previews the email without sending", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    const res = await POST(post({ ...base, audience: { kind: "event" }, dryRun: true }), params)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.recipients).toBe(2)
    expect(body.audience).toBe("tous les bénévoles inscrits")
    expect(body.preview.subject).toBe("Info de dernière minute — Fête")
    expect(body.preview.html).toContain("Venez 10 min avant.")
    expect(body.preview.html).toContain("/my/apercu")
    expect(body.addressesToVerify).toBe(0)
    expect(enqueueNotifications).not.toHaveBeenCalled()
    expect(logEvent).not.toHaveBeenCalled()
  })

  it("dry run: counts how many recipients have an address to verify, warning only (#599)", async () => {
    // Alice's current address was permanently rejected; Bob's and Carla's are fine.
    deliveryOutcomeFindMany.mockResolvedValue([
      { volunteerId: "alice", addressHash: addressHash("alice@x.ch", "a".repeat(32)), outcome: "rejected_permanent", createdAt: new Date() },
    ])
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    const res = await POST(post({ ...base, audience: { kind: "event" }, dryRun: true }), params)
    const body = await res.json()
    expect(body.addressesToVerify).toBe(1)
  })

  it("an assistant's draft (lot 4) goes once: consumed with the send; a second send of it sends nothing", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    expect((await POST(post({ ...base, audience: { kind: "event" }, draftId: "dr-1" }), params)).status).toBe(200)
    expect(draftDelete.mock.calls[0][0].where).toMatchObject({ id: "dr-1", eventId: "evt-a", organizationId: "org-a" })
    draftDelete.mockResolvedValue({ count: 0 })
    enqueueNotifications.mockClear()
    deliverAfterResponse.mockClear()
    const again = await POST(post({ ...base, audience: { kind: "event" }, draftId: "dr-1" }), params)
    expect(again.status).toBe(409)
    expect(deliverAfterResponse).not.toHaveBeenCalled()
  })
  it("sends one email per person through the outbox, with their shifts in the audience, and logs it", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    const res = await POST(post({ ...base, audience: { kind: "role", roleName: "Bar" } }), params)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ sent: 1, audience: "les bénévoles du poste « Bar »", pushDevices: 0 })
    const payloads = enqueueNotifications.mock.calls[0][0]
    expect(payloads).toHaveLength(1)
    expect(payloads[0]).toMatchObject({ kind: "targeted_message", recipient: { email: "alice@x.ch" }, data: { subject: base.subject, message: base.message, editToken: "tok-r1" } })
    expect(payloads[0].data.shifts.map((s: { label: string }) => s.label)).toEqual(["Bar", "Bar soir"])
    expect(payloads[0].dedupeKey).toMatch(/^message:.+:alice$/)
    expect(deliverAfterResponse).toHaveBeenCalledWith(["row-1", "row-2"])
    expect(logEvent.mock.calls[0][0]).toMatchObject({ action: "message.sent", entityType: "Event", changes: { recipients: { to: 1 } } })
    // A large audience fits: the send transaction is not held to Prisma's default 5 s (#1836).
    expect(txOptions.at(-1)).toEqual({ timeout: 60_000, maxWait: 10_000 })
    // Exactly one history row (#467), with the author, the text, the audience and the count, and
    // the emails linked to it.
    expect(historyCreate).toHaveBeenCalledOnce()
    expect(historyCreate.mock.calls[0][0].data).toEqual({
      organizationId: "org-a", eventId: "evt-a", authorId: "adm-1", authorName: "Léa Admin",
      subject: base.subject, message: base.message, audienceLabel: "les bénévoles du poste « Bar »", recipientCount: 1,
      pushRequested: false, pushDevices: 0,
    })
    expect(enqueueNotifications.mock.calls[0][2]).toEqual({ organizationId: "org-a", targetedMessageId: "msg-1", batch: expect.objectContaining({ kind: "targeted_message" }) })
  })

  it("waitlist audience: waiting people, no shift list in the email", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    const res = await POST(post({ ...base, audience: { kind: "waitlist" } }), params)
    expect(res.status).toBe(200)
    const payloads = enqueueNotifications.mock.calls[0][0]
    expect(payloads.map((p: { recipient: { email: string } }) => p.recipient.email)).toEqual(["carla@x.ch"])
    expect(payloads[0].data.shifts).toEqual([])
    // A waitlist entry's link would open on « introuvable »: none is sent.
    expect(payloads[0].data.editToken).toBeUndefined()
  })

  it("refuses an empty audience, a shift of another event, a bad body, and too many sends", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    expect((await POST(post({ ...base, audience: { kind: "role", roleName: "Sécurité" } }), params)).status).toBe(400)
    ;(db.shift as { findFirst: ReturnType<typeof vi.fn> }).findFirst.mockResolvedValue(null)
    expect((await POST(post({ ...base, audience: { kind: "shift", shiftId: "other" } }), params)).status).toBe(400)
    expect((await POST(post({ audience: { kind: "event" }, subject: "", message: "x" }), params)).status).toBe(400)
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, retryAfter: 60 })
    expect((await POST(post({ ...base, audience: { kind: "event" } }), params)).status).toBe(429)
    expect(enqueueNotifications).not.toHaveBeenCalled()
  })

  it("refuses a message that still contains [à compléter], before anything is sent (#1414)", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    for (const body of [
      { ...base, message: "Rendez-vous à [à compléter : entrée]", audience: { kind: "event" } },
      { ...base, subject: "Info [à compléter : lieu]", audience: { kind: "event" } },
    ]) {
      const res = await POST(post(body), params)
      expect(res.status).toBe(400)
      expect((await res.json()).error).toMatch(/à compléter/)
    }
    // Even a dry run (the preview) refuses it, like an unknown variable.
    expect((await POST(post({ ...base, message: "À [à compléter]", audience: { kind: "event" }, dryRun: true }), params)).status).toBe(400)
    expect(enqueueNotifications).not.toHaveBeenCalled()
    expect(historyCreate).not.toHaveBeenCalled()
  })

  it("adds a push to the recipients' devices when asked, after the response, apart from the emails (#468)", async () => {
    push.pushDeviceCount.mockResolvedValue(2)
    afterCallbacks.length = 0
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    const dry = await POST(post({ ...base, audience: { kind: "role", roleName: "Bar" }, dryRun: true }), params)
    expect(await dry.json()).toMatchObject({ recipients: 1, pushDevices: 2 })
    const res = await POST(post({ ...base, message: "Parking nord.\nDétails ci-dessous.", audience: { kind: "role", roleName: "Bar" }, push: true }), params)
    expect(await res.json()).toMatchObject({ sent: 1, pushDevices: 2 })
    expect(historyCreate.mock.calls[0][0].data).toMatchObject({ pushRequested: true, pushDevices: 2 })
    expect(enqueueNotifications).toHaveBeenCalledOnce() // the email goes anyway
    expect(push.sendTargetedPush).not.toHaveBeenCalled()
    for (const fn of afterCallbacks) await fn()
    expect(push.sendTargetedPush).toHaveBeenCalledWith("msg-1", [{ volunteerId: "alice", url: "/my/tok-r1", title: base.subject, body: "Parking nord." }], { title: base.subject, body: "Parking nord.", tag: "message-msg-1" })
  })

  it("sends no push without the option", async () => {
    push.pushDeviceCount.mockResolvedValue(0)
    afterCallbacks.length = 0
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    await POST(post({ ...base, audience: { kind: "event" } }), params)
    for (const fn of afterCallbacks) await fn()
    expect(push.sendTargetedPush).not.toHaveBeenCalled()
  })

  it("writes to invited people without a confirmed shift, with their invitation link (#481)", async () => {
    Object.assign(db, {
      memberInvite: {
        findMany: vi.fn().mockResolvedValue([
          { volunteerId: "alice", sentAt: new Date("2026-06-01"), tokenEnc: null, tokenLegacy: "inv-alice", volunteer: { firstName: "Alice", email: "alice@x.ch" } },
          { volunteerId: "dan", sentAt: new Date("2026-06-01"), tokenEnc: null, tokenLegacy: "inv-dan", volunteer: { firstName: "Dan", email: "dan@x.ch" } },
          { volunteerId: "carla", sentAt: new Date("2026-06-01"), tokenEnc: null, tokenLegacy: "inv-carla", volunteer: { firstName: "Carla", email: "carla@x.ch" } },
        ]),
      },
    })
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    const dry = await (await POST(post({ ...base, audience: { kind: "invited_without_shift" }, dryRun: true }), params)).json()
    // Alice has confirmed shifts; Dan has nothing; Carla is only on the waitlist.
    expect(dry).toMatchObject({ recipients: 2, waitlistOnly: 1, declinedExcluded: 0, audience: "les invités sans créneau confirmé" })
    enqueueNotifications.mockClear()
    await POST(post({ ...base, audience: { kind: "invited_without_shift" } }), params)
    const payloads = enqueueNotifications.mock.calls[0][0]
    expect(payloads.map((p: { recipient: { email: string } }) => p.recipient.email).sort()).toEqual(["carla@x.ch", "dan@x.ch"])
    for (const p of payloads) {
      expect(p.data.shifts).toEqual([])
      expect(p.data.editToken).toBeUndefined()
      expect(new URL(p.data.signupUrl).searchParams.get("token")).toMatch(/^inv-/)
    }
  })

  it("leaves out people who declined (#558), and says how many", async () => {
    Object.assign(db, {
      memberInvite: {
        findMany: vi.fn().mockResolvedValue([
          { volunteerId: "dan", sentAt: new Date("2026-06-01"), declinedAt: null, tokenEnc: null, tokenLegacy: "inv-dan", volunteer: { firstName: "Dan", email: "dan@x.ch" } },
          { volunteerId: "fred", sentAt: new Date("2026-06-01"), declinedAt: new Date("2026-06-02"), tokenEnc: null, tokenLegacy: "inv-fred", volunteer: { firstName: "Fred", email: "fred@x.ch" } },
        ]),
      },
    })
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    const dry = await (await POST(post({ ...base, audience: { kind: "invited_without_shift" }, dryRun: true }), params)).json()
    expect(dry).toMatchObject({ recipients: 1, declinedExcluded: 1 })
    enqueueNotifications.mockClear()
    const res = await (await POST(post({ ...base, audience: { kind: "invited_without_shift" } }), params)).json()
    expect(res).toMatchObject({ sent: 1, declinedExcluded: 1 })
    const payloads = enqueueNotifications.mock.calls[0][0]
    expect(payloads.map((p: { recipient: { email: string } }) => p.recipient.email)).toEqual(["dan@x.ch"])
  })

  it("replaces template variables per recipient and refuses unknown or misplaced ones (#482)", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/message/route")
    const bad = await POST(post({ subject: "Bonjour {nom}", message: "x", audience: { kind: "event" } }), params)
    expect(bad.status).toBe(400)
    expect((await bad.json()).error).toMatch(/Variable inconnue/)
    expect((await POST(post({ subject: "Salut", message: "Au {poste}", audience: { kind: "event" } }), params)).status).toBe(400)
    enqueueNotifications.mockClear()
    const ok = await POST(post({ subject: "Merci {prénom}", message: "{prénom}, le poste {poste} de {événement} compte sur toi. {{code}}", audience: { kind: "role", roleName: "Bar" } }), params)
    expect(ok.status).toBe(200)
    const [payload] = enqueueNotifications.mock.calls[0][0]
    expect(payload.data.subject).toBe("Merci Alice")
    expect(payload.data.message).toBe("Alice, le poste Bar de Fête compte sur toi. {code}")
    // The history keeps the text as written.
    expect(historyCreate.mock.calls.at(-1)![0].data.subject).toBe("Merci {prénom}")
  })

  describe("sector audience (#1170)", () => {
    const sectorEvent = { sectorsEnabled: true, sectorsAdoptedAt: new Date("2026-10-01"), sectors: [{ id: "sec-bar", name: "Buvette", displayOrder: 0, archivedAt: null }, { id: "sec-old", name: "Ancien", displayOrder: 1, archivedAt: new Date() }] }
    const withSectors = (sectorRead: unknown, liveShifts: unknown[]) => {
      const main = (db.event as { findFirst: ReturnType<typeof vi.fn> }).findFirst.getMockImplementation() as ((a: unknown) => unknown) | undefined
      ;(db.event as { findFirst: ReturnType<typeof vi.fn> }).findFirst = vi.fn(async (args: { select: Record<string, unknown> }) =>
        "sectorsAdoptedAt" in args.select ? sectorRead : (main ? main(args) : { id: "evt-a", title: "Fête", organizationId: "org-a", organization: { name: "Org", slug: "org" } }))
      db.shift = { findFirst: vi.fn().mockResolvedValue({ id: "bar1" }), findMany: vi.fn().mockResolvedValue(liveShifts) }
    }
    const live = [
      { roleName: "Bar", sectorId: "sec-bar", updatedAt: new Date("2026-10-02") },
      { roleName: "Accueil", sectorId: null, updatedAt: new Date("2026-10-02") },
    ]

    it("counts and writes to the confirmed people of the sector's postes, once each, with their shifts there", async () => {
      withSectors(sectorEvent, live)
      const { POST } = await import("@/app/api/admin/events/[id]/message/route")
      const dry = await (await POST(post({ ...base, audience: { kind: "sector", sectorId: "sec-bar" }, dryRun: true }), params)).json()
      expect(dry).toMatchObject({ recipients: 1, audience: "les bénévoles du secteur « Buvette »" })
      const res = await (await POST(post({ ...base, audience: { kind: "sector", sectorId: "sec-bar" } }), params)).json()
      expect(res).toMatchObject({ sent: 1, audience: "les bénévoles du secteur « Buvette »" })
      const payloads = enqueueNotifications.mock.calls[0][0]
      // Alice only: Carla is waiting on the Bar, Bob is on the Accueil.
      expect(payloads.map((p: { recipient: { email: string } }) => p.recipient.email)).toEqual(["alice@x.ch"])
      expect(payloads[0].data.shifts).toHaveLength(2)
    })

    it("« Autres postes » writes to the postes without a sector", async () => {
      withSectors(sectorEvent, live)
      const { POST } = await import("@/app/api/admin/events/[id]/message/route")
      const dry = await (await POST(post({ ...base, audience: { kind: "sector", sectorId: "autres" }, dryRun: true }), params)).json()
      expect(dry).toMatchObject({ recipients: 1, audience: "les bénévoles des « Autres postes »" })
    })

    it("refuses an archived, unknown or foreign sector, and an event without sectors, sending nothing (never everyone)", async () => {
      const { POST } = await import("@/app/api/admin/events/[id]/message/route")
      for (const [read, sectorId] of [[sectorEvent, "sec-old"], [sectorEvent, "sec-of-org-b"], [{ sectorsEnabled: false, sectorsAdoptedAt: null, sectors: [] }, "autres"]] as const) {
        withSectors(read, live)
        enqueueNotifications.mockClear()
        const res = await POST(post({ ...base, audience: { kind: "sector", sectorId } }), params)
        expect(res.status).toBe(400)
        expect((await res.json()).error).toBe("Secteur introuvable dans cet événement.")
        expect(enqueueNotifications).not.toHaveBeenCalled()
      }
    })

    it("refuses {poste} and {créneau} for a sector audience", async () => {
      withSectors(sectorEvent, live)
      const { POST } = await import("@/app/api/admin/events/[id]/message/route")
      expect((await POST(post({ subject: "Salut", message: "Au {poste}", audience: { kind: "sector", sectorId: "sec-bar" } }), params)).status).toBe(400)
    })
  })
})
