import { describe, it, expect, vi, beforeEach } from "vitest"
// Workload protection (#1171) runs on Postgres (src/__integration__/workload-policy.int.test.ts): off here.
vi.mock("@/lib/workload-guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workload-guard")>()),
  lockWorkloadShared: vi.fn(), lockVolunteerRows: vi.fn(), readWorkloadGate: vi.fn(async () => ({ kind: "off" })),
  committedDuty: vi.fn(async () => []), checkScheduleEdit: vi.fn(async () => []),
}))
import { hashCharterText } from "@/lib/charter-hash"
import { buildVolunteerCharter, DEFAULT_VOLUNTEER_CHARTER } from "@/lib/volunteer-charter"

// Proof of acceptance of the volunteer charter (#569): the public sign-up refuses without the
// checkbox, and stores the hash of the exact text shown plus the acceptance date on every
// registration it creates, upserting the matching CharterVersion (hash → text) once.

const m = vi.hoisted(() => ({
  eventFindFirst: vi.fn(),
  shiftFindMany: vi.fn(),
  txCreate: vi.fn(),
  charterUpsert: vi.fn(),
}))

vi.mock("@/lib/prisma", async () => {
  const locked = (await import("./helpers/locked-shifts")).lockedShiftReads()
  return ({
  prisma: {
    // A sign-up on an absence day is recalled in its emails (#1923).
    volunteerAbsence: { findMany: vi.fn(async () => []) },
      charterVersion: { upsert: m.charterUpsert },
    eventQuestion: { findMany: vi.fn().mockResolvedValue([]) },
    event: { findFirst: m.eventFindFirst },
    shift: { findMany: locked.top(m.shiftFindMany) },
    volunteer: { findFirst: vi.fn().mockResolvedValue(null) },
    registration: { findMany: vi.fn().mockResolvedValue([]) },
    memberInvite: { findFirst: vi.fn() },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn({
      $queryRaw: vi.fn().mockResolvedValue([{ id: "locked" }]), // the member lock (#285): the row it locked
      shift: { findMany: locked.tx(vi.fn().mockResolvedValue([])) },
      volunteer: { createMany: vi.fn().mockResolvedValue({ count: 1 }), findFirstOrThrow: vi.fn().mockResolvedValue({ id: "vol-1" }) },
      charterVersion: { upsert: m.charterUpsert },
      rosterConsent: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() },
      shiftDecline: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      registration: { findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        groupBy(this: unknown, a: unknown) { return import("./helpers/signup-batch-queries").then((h) => h.groupByViaCount(this, a)) }, createManyAndReturn(this: unknown, a: unknown) { return import("./helpers/signup-batch-queries").then((h) => h.createManyViaCreate(this, a)) }, aggregate: vi.fn().mockResolvedValue({ _max: { waitingPosition: null } }),
        create: m.txCreate,
      },
    })),
  },
})
})
vi.mock("@/lib/notification-helpers", () => ({ sendConfirmationEmail: vi.fn(), sendAdminNotification: vi.fn() }))
vi.mock("@/lib/notifications", () => ({ sendNotification: vi.fn() }))
vi.mock("@/lib/notifications/outbox", () => ({ collectNotifications: () => ({ send: vi.fn(), payloads: [] }), enqueueNotifications: vi.fn().mockResolvedValue([]), deliverAfterResponse: vi.fn() }))
vi.mock("@/lib/sector-leaders", () => ({ notifySectorLeadersOfSignup: vi.fn() }))
vi.mock("@/lib/event-log", () => ({ logEvent: vi.fn() }))

const bar = { id: "s1", label: "Bar", roleName: "Bar", capacity: 5, minAge: null, waitlistEnabled: false, registrations: [], reservedTags: [], date: new Date("2030-06-01T00:00:00Z"), startTime: "10:00", endTime: "12:00" }

const post = (extra: Record<string, unknown> = {}) => new Request("http://localhost/api/public/registrations", {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-forwarded-for": `t-${Math.random()}` },
  body: JSON.stringify({ eventId: "evt-1", shiftIds: ["s1"], firstName: "Léa", lastName: "M", email: "lea@x.ch", consent: true, charterAccepted: true, ...extra }),
})

describe("POST /api/public/registrations — proof of charter acceptance (#569)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    m.eventFindFirst.mockResolvedValue({
      id: "evt-1", organizationId: "org-a", title: "Fête", confirmationMessage: null,
      organization: { slug: "a", timeZone: null, volunteerCharter: null, hasOrgInsurance: true },
    })
    m.shiftFindMany.mockResolvedValue([bar])
    m.txCreate.mockResolvedValue({ id: "reg-1", shiftId: "s1", status: "active", waitingPosition: null })
  })

  it("refuses an explicit refusal of the charter, with a readable message pointing at the checkbox", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const res = await POST(post({ charterAccepted: false }))
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.field).toBe("charterAccepted")
    expect(data.error).toContain("convention des bénévoles")
    expect(data.error).not.toContain("charterAccepted")
    expect(m.shiftFindMany).not.toHaveBeenCalled()
  })

  // Required since #696: a page opened before the field was sent gets the same readable refusal,
  // with a hint to reload. The event is read first (its organisation decides whether a convention
  // is asked, #1468); nothing is stored.
  it("refuses a sign-up that does not send the field, asking to reload the page", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const res = await POST(post({ charterAccepted: undefined }))
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.field).toBe("charterAccepted")
    expect(data.error).toContain("recharge la page")
    expect(m.shiftFindMany).not.toHaveBeenCalled()
    expect(m.txCreate).not.toHaveBeenCalled()
    expect(m.charterUpsert).not.toHaveBeenCalled()
  })

  it("stores the hash of the default text and the acceptance date on the created registration", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const res = await POST(post())
    expect(res.status).toBeLessThan(300)
    const expectedHash = hashCharterText(DEFAULT_VOLUNTEER_CHARTER)
    expect(m.txCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ charterAcceptedHash: expectedHash, charterAcceptedAt: expect.any(Date) }),
    }))
    expect(m.charterUpsert).toHaveBeenCalledWith({
      where: { organizationId_hash: { organizationId: "org-a", hash: expectedHash } },
      create: { organizationId: "org-a", hash: expectedHash, text: DEFAULT_VOLUNTEER_CHARTER },
      update: {},
    })
  })

  // Regression: with the switch off and no custom text, the « with insurance » default was hashed.
  it("hashes the default for the organization's insurance choice when its switch is off", async () => {
    m.eventFindFirst.mockResolvedValue({
      id: "evt-1", organizationId: "org-a", title: "Fête", confirmationMessage: null,
      organization: { slug: "a", timeZone: null, volunteerCharter: null, hasOrgInsurance: false },
    })
    const { POST } = await import("@/app/api/public/registrations/route")
    await POST(post())
    const shown = buildVolunteerCharter({ hasOrgInsurance: false })
    expect(m.charterUpsert).toHaveBeenCalledWith(expect.objectContaining({
      create: { organizationId: "org-a", hash: hashCharterText(shown), text: shown },
    }))
    expect(hashCharterText(shown)).not.toBe(hashCharterText(DEFAULT_VOLUNTEER_CHARTER))
  })

  it("hashes the organization's own custom text instead, when it set one", async () => {
    const custom = "Notre convention à nous, différente du texte par défaut."
    m.eventFindFirst.mockResolvedValue({
      id: "evt-1", organizationId: "org-a", title: "Fête", confirmationMessage: null,
      organization: { slug: "a", timeZone: null, volunteerCharter: custom },
    })
    const { POST } = await import("@/app/api/public/registrations/route")
    await POST(post())
    const expectedHash = hashCharterText(custom)
    expect(m.txCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ charterAcceptedHash: expectedHash }),
    }))
    expect(m.charterUpsert).toHaveBeenCalledWith(expect.objectContaining({
      create: { organizationId: "org-a", hash: expectedHash, text: custom },
    }))
  })

  // No convention asked (#1468): the sign-up goes through without the flag, stores no proof and
  // writes no CharterVersion.
  it("accepts a sign-up without acceptance when the organisation asks for no convention", async () => {
    m.eventFindFirst.mockResolvedValue({
      id: "evt-1", organizationId: "org-a", title: "Fête", confirmationMessage: null,
      organization: { slug: "a", timeZone: null, volunteerCharter: null, hasOrgInsurance: true, volunteerConventionEnabled: false },
    })
    const { POST } = await import("@/app/api/public/registrations/route")
    const res = await POST(post({ charterAccepted: undefined }))
    expect(res.status).toBeLessThan(300)
    expect(m.txCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ charterAcceptedHash: null, charterAcceptedAt: null }),
    }))
    expect(m.charterUpsert).not.toHaveBeenCalled()
  })

  it("ignores a stale acceptance from a page loaded before the convention was turned off", async () => {
    m.eventFindFirst.mockResolvedValue({
      id: "evt-1", organizationId: "org-a", title: "Fête", confirmationMessage: null,
      organization: { slug: "a", timeZone: null, volunteerCharter: null, hasOrgInsurance: true, volunteerConventionEnabled: false },
    })
    const { POST } = await import("@/app/api/public/registrations/route")
    const res = await POST(post({ charterAccepted: true }))
    expect(res.status).toBeLessThan(300)
    expect(m.txCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ charterAcceptedHash: null, charterAcceptedAt: null }),
    }))
    expect(m.charterUpsert).not.toHaveBeenCalled()
  })

  it("ignores an explicit refusal from a page loaded before the convention was turned off", async () => {
    m.eventFindFirst.mockResolvedValue({
      id: "evt-1", organizationId: "org-a", title: "Fête", confirmationMessage: null,
      organization: { slug: "a", timeZone: null, volunteerCharter: null, hasOrgInsurance: true, volunteerConventionEnabled: false },
    })
    const { POST } = await import("@/app/api/public/registrations/route")
    const res = await POST(post({ charterAccepted: false }))
    expect(res.status).toBeLessThan(300)
    expect(m.txCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ charterAcceptedHash: null, charterAcceptedAt: null }),
    }))
    expect(m.charterUpsert).not.toHaveBeenCalled()
  })
})
