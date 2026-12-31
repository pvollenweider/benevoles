// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { hashToken } from "@/lib/token-hash"
import { frenchWorkload } from "@/lib/workload-answer"
import { activePolicy, buildPolicy, type WorkloadFinding, type WorkloadPolicyValues } from "@/lib/workload-policy"
import { SIGNUP_ADDRESS_LIMIT } from "@/lib/signup-limits"

// Targeted branch and error-path tests pinning down POST /api/public/registrations (#1703).

const m = vi.hoisted(() => ({
  eventFindFirst: vi.fn(),
  shiftFindMany: vi.fn(),
  txShiftFindMany: vi.fn(),
  shiftShareLinkFindFirst: vi.fn(),
  groupLinkFindFirst: vi.fn(),
  questionFindMany: vi.fn(),
  txQuestionFindMany: vi.fn(),
  volFindFirst: vi.fn(),
  volUpdate: vi.fn(),
  txVolCreateMany: vi.fn(),
  txVolFindFirstOrThrow: vi.fn(),
  txVolFindFirst: vi.fn(),
  txVolUpdate: vi.fn(),
  inviteFindFirst: vi.fn(),
  inviteUpdateMany: vi.fn(),
  regFindFirst: vi.fn(),
  regFindMany: vi.fn(),
  regUpdateMany: vi.fn(),
  txRegFindFirst: vi.fn(),
  txRegFindMany: vi.fn(),
  txRegCount: vi.fn(),
  txRegAggregate: vi.fn(),
  txRegCreate: vi.fn(),
  txRegUpdateMany: vi.fn(),
  txQueryRaw: vi.fn(),
  charterUpsert: vi.fn(),
  txCharterUpsert: vi.fn(),
  rosterFindUnique: vi.fn(),
  rosterUpsert: vi.fn(),
  txAnswerFindMany: vi.fn(),
  txAnswerUpsert: vi.fn(),
  txAnswerCreateMany: vi.fn(),
  txAnswerDeleteMany: vi.fn(),
  confirmationFindFirst: vi.fn(),
  txConfirmationFindFirst: vi.fn(),
  txConfirmationCreate: vi.fn(),
  txConfirmationUpdateMany: vi.fn(),
  txEventLimitFindFirst: vi.fn(),
  txEventPlaceFindMany: vi.fn(),
  readWorkloadGate: vi.fn(),
  enqueueNotifications: vi.fn(),
  deliverAfterResponse: vi.fn(),
  sendNotification: vi.fn(),
  sendSignupNotice: vi.fn(),
  queueAddedShiftsConfirmation: vi.fn(),
  promoteNextInWaitlist: vi.fn(),
  logEvent: vi.fn(),
  reportError: vi.fn(),
  confirmationDeadlineLabel: vi.fn(),
  judgeDutyChange: vi.fn(),
  txOverride: null as null | (() => Record<string, unknown>),
}))

const lockedRef = vi.hoisted(() => ({
  current: null as null | { override: (id: string, change: Record<string, unknown>) => void; reset: () => void },
}))

vi.mock("@/lib/workload-guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workload-guard")>()),
  lockWorkloadShared: vi.fn(),
  lockVolunteerRows: vi.fn(),
  judgeDutyChange: (...args: unknown[]) => m.judgeDutyChange(...args),
  readWorkloadGate: (...args: unknown[]) => m.readWorkloadGate(...args),
}))

// The series asked with a request (#1921) have their own tests (registration-series-signup.int.test.ts).
vi.mock("@/lib/registration-series-signup", () => ({
  SIGNUP_SERIES_MAX: 10,
  seriesConfirmPayload: vi.fn(async () => null),
  seriesSlots: vi.fn(async () => []),
  createPendingSeries: vi.fn(async () => 0),
  createSeriesAtSignup: vi.fn(async () => 0),
  activatePendingSeries: vi.fn(async () => []),
  stopPendingSeries: vi.fn(async () => 0),
  produceConfirmedSeries: vi.fn(async () => {}),
}))
vi.mock("@/lib/prisma", async () => {
  const locked = (await import("./helpers/locked-shifts")).lockedShiftReads()
  lockedRef.current = locked
  const tx = () => ({
    $queryRaw: (...args: unknown[]) => m.txQueryRaw(...args),
    shift: { findMany: locked.tx(m.txShiftFindMany) },
    event: { findFirst: m.eventFindFirst },
    eventPlace: { findMany: m.txEventPlaceFindMany },
    eventVolunteerLimit: { findFirst: m.txEventLimitFindFirst },
    volunteer: {
      createMany: m.txVolCreateMany,
      findFirstOrThrow: m.txVolFindFirstOrThrow,
      findFirst: m.txVolFindFirst,
      update: m.txVolUpdate,
    },
    memberInvite: { findFirst: m.inviteFindFirst },
    charterVersion: { upsert: m.txCharterUpsert },
    rosterConsent: { findUnique: m.rosterFindUnique, upsert: m.rosterUpsert },
    shiftDecline: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    eventQuestion: { findMany: m.txQuestionFindMany },
    questionAnswer: {
      findMany: m.txAnswerFindMany,
      upsert: m.txAnswerUpsert,
      createMany: m.txAnswerCreateMany,
      deleteMany: m.txAnswerDeleteMany,
    },
    signupConfirmation: {
      findFirst: m.txConfirmationFindFirst,
      create: m.txConfirmationCreate,
      updateMany: m.txConfirmationUpdateMany,
    },
    registration: {
      findFirst: m.txRegFindFirst,
      findMany: m.txRegFindMany,
      count: m.txRegCount,
      groupBy(this: unknown, a: unknown) { return import("./helpers/signup-batch-queries").then((h) => h.groupByViaCount(this, a)) }, createManyAndReturn(this: unknown, a: unknown) { return import("./helpers/signup-batch-queries").then((h) => h.createManyViaCreate(this, a)) }, aggregate: m.txRegAggregate,
      create: m.txRegCreate,
      updateMany: m.txRegUpdateMany,
    },
  })
  return {
    prisma: {
      // A sign-up on an absence day is recalled in its emails (#1923).
      volunteerAbsence: { findMany: vi.fn(async () => []) },
      charterVersion: { upsert: m.charterUpsert },
      eventQuestion: { findMany: m.questionFindMany },
      eventGroupLink: { findFirst: m.groupLinkFindFirst },
      shiftShareLink: { findFirst: m.shiftShareLinkFindFirst },
      event: { findFirst: m.eventFindFirst },
      shift: { findMany: locked.top(m.shiftFindMany) },
      volunteer: { findFirst: m.volFindFirst, update: m.volUpdate },
      memberInvite: { findFirst: m.inviteFindFirst, updateMany: m.inviteUpdateMany },
      signupConfirmation: { findFirst: m.confirmationFindFirst },
      registration: {
        findFirst: m.regFindFirst,
        findMany: m.regFindMany,
        updateMany: m.regUpdateMany,
      },
      $transaction: vi.fn(async (fn: (t: ReturnType<typeof tx>) => unknown) => fn(m.txOverride ? (m.txOverride() as ReturnType<typeof tx>) : tx())),
    },
  }
})

vi.mock("@/lib/notification-helpers", () => ({ sendConfirmationEmail: vi.fn(), sendAdminNotification: vi.fn() }))
vi.mock("@/lib/notifications", () => ({ sendNotification: (...args: unknown[]) => m.sendNotification(...args) }))
vi.mock("@/lib/notifications/outbox", () => ({
  collectNotifications: () => ({ payloads: [], send: async () => ({ ok: true }) }),
  enqueueNotifications: (...args: unknown[]) => m.enqueueNotifications(...args),
  deliverAfterResponse: (...args: unknown[]) => m.deliverAfterResponse(...args),
}))
vi.mock("@/lib/notifications/added-shifts-confirmation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/notifications/added-shifts-confirmation")>()),
  queueAddedShiftsConfirmation: (...args: unknown[]) => m.queueAddedShiftsConfirmation(...args),
}))
vi.mock("@/lib/signup-notice", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/signup-notice")>()),
  sendSignupNotice: (...args: unknown[]) => m.sendSignupNotice(...args),
}))
vi.mock("@/lib/signup-confirmation", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/signup-confirmation")>()
  return {
    ...orig,
    confirmationDeadlineLabel: (...args: Parameters<typeof orig.confirmationDeadlineLabel>) => m.confirmationDeadlineLabel(...args),
  }
})
vi.mock("@/lib/sector-leaders", () => ({ notifySectorLeadersOfSignup: vi.fn() }))
vi.mock("@/lib/event-log", () => ({ logEvent: (...args: unknown[]) => m.logEvent(...args) }))
vi.mock("@/lib/org-activity", () => ({ touchOrgActivity: vi.fn() }))
vi.mock("@/lib/waitlist", () => ({ promoteNextInWaitlist: (...args: unknown[]) => m.promoteNextInWaitlist(...args) }))
vi.mock("@/lib/report-error", () => ({ reportError: (...args: unknown[]) => m.reportError(...args) }))

const EVENT = (over: Record<string, unknown> = {}) => ({
  id: "evt-1",
  organizationId: "org-a",
  title: "Festival",
  publicStatus: "published",
  registrationsOpen: true,
  registrationOpensAt: null,
  registrationClosesAt: null,
  confirmationMessage: "À bientôt !",
  requirePhone: false,
  requireEmailConfirmation: false,
  overlapsAllowed: false,
  shiftRosterEnabled: false,
  cancelDeadlineDays: null,
  cancelDeadlineHours: null,
  startDate: new Date("2030-07-04T00:00:00Z"),
  endDate: new Date("2030-07-05T00:00:00Z"),
  organization: {
    slug: "asso",
    timeZone: "Europe/Zurich",
    volunteerCharter: null,
    hasOrgInsurance: false,
    volunteerConventionEnabled: true,
  },
  ...over,
})

const SHIFT = (over: Record<string, unknown> = {}) => ({
  id: "s1",
  label: "Bar",
  roleName: "Bar",
  capacity: 5,
  minAge: null,
  waitlistEnabled: false,
  requiresApproval: false,
  date: new Date("2030-07-04T00:00:00Z"),
  startTime: "10:00",
  endTime: "12:00",
  status: "open",
  overlapAllowed: false,
  assignedOnly: false,
  reservedTags: [] as string[],
  reservedQuestionId: null,
  reservedAnswers: [] as string[],
  maxPerVolunteer: null,
  mealOnTheGo: false,
  placeId: null,
  registrations: [] as unknown[],
  ...over,
})

function setupShifts(rows: ReturnType<typeof SHIFT>[]) {
  m.shiftFindMany.mockImplementation(async (args?: { where?: { id?: { in?: string[] }; roleName?: { in?: string[] } } }) => {
    if (args?.where?.id?.in) return rows.filter((r) => args.where!.id!.in!.includes(r.id))
    if (args?.where?.roleName?.in) return rows.filter((r) => args.where!.roleName!.in!.includes(r.roleName))
    return rows.filter((r) => r.assignedOnly)
  })
}

const VALID_BODY = {
  eventId: "evt-1",
  shiftIds: ["s1"],
  firstName: "Léa",
  lastName: "Martin",
  email: "lea@example.org",
  consent: true,
  charterAccepted: true,
}

function makeRequest(body: unknown = VALID_BODY, extraHeaders: Record<string, string> = {}) {
  return new Request("http://localhost/api/public/registrations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `ip-${Math.random()}`,
      ...extraHeaders,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  })
}

const WORKLOAD_VALUES: WorkloadPolicyValues = {
  serviceDayStart: "08:00",
  maxContinuousMinutes: 4 * 60,
  minBreakMinutes: 30,
  maxDailyMinutes: 8 * 60,
  maxEventMinutes: 20 * 60,
  minRestMinutes: 10 * 60,
  maxIdleGapMinutes: 2 * 60,
}

const WORKLOAD_POLICY = activePolicy(buildPolicy(WORKLOAD_VALUES, "Europe/Zurich"), {
  startDate: "2030-07-01",
  endDate: "2030-07-10",
})

beforeEach(async () => {
  vi.clearAllMocks()
  m.txOverride = null
  const origConfirm = await vi.importActual<typeof import("@/lib/signup-confirmation")>("@/lib/signup-confirmation")
  const origWorkload = await vi.importActual<typeof import("@/lib/workload-guard")>("@/lib/workload-guard")
  m.confirmationDeadlineLabel.mockImplementation(origConfirm.confirmationDeadlineLabel)
  m.judgeDutyChange.mockImplementation(origWorkload.judgeDutyChange)
  m.eventFindFirst.mockResolvedValue(EVENT())
  setupShifts([SHIFT()])
  m.txShiftFindMany.mockResolvedValue([])
  m.shiftShareLinkFindFirst.mockResolvedValue(null)
  m.groupLinkFindFirst.mockResolvedValue(null)
  m.questionFindMany.mockResolvedValue([])
  m.txQuestionFindMany.mockResolvedValue([])
  m.volFindFirst.mockResolvedValue(null)
  m.txVolCreateMany.mockResolvedValue({ count: 1 })
  m.txVolFindFirstOrThrow.mockResolvedValue({ id: "vol-1" })
  m.txVolFindFirst.mockResolvedValue({ email: "lea@example.org", firstName: "Léa", lastName: "Martin", birthDate: null })
  m.inviteFindFirst.mockResolvedValue(null)
  m.inviteUpdateMany.mockResolvedValue({ count: 0 })
  m.regFindFirst.mockResolvedValue(null)
  m.regFindMany.mockResolvedValue([])
  m.regUpdateMany.mockResolvedValue({ count: 0 })
  m.txRegFindFirst.mockResolvedValue(null)
  m.txRegFindMany.mockResolvedValue([])
  m.txRegCount.mockResolvedValue(0)
  m.txRegAggregate.mockResolvedValue({ _max: { waitingPosition: null } })
  m.txRegCreate.mockImplementation(async ({ data }: { data: { shiftId: string; status: string; waitingPosition?: number | null } }) => ({
    id: `reg-${data.shiftId}`,
    shiftId: data.shiftId,
    status: data.status,
    waitingPosition: data.waitingPosition ?? null,
  }))
  m.txRegUpdateMany.mockResolvedValue({ count: 0 })
  m.txQueryRaw.mockResolvedValue([{ id: "vol-1", erasedAt: null, email: "lea@example.org" }])
  m.charterUpsert.mockResolvedValue({})
  m.txCharterUpsert.mockResolvedValue({})
  m.rosterFindUnique.mockResolvedValue(null)
  m.txAnswerFindMany.mockResolvedValue([])
  m.confirmationFindFirst.mockResolvedValue(null)
  m.txConfirmationFindFirst.mockResolvedValue(null)
  m.txConfirmationCreate.mockResolvedValue({ id: "conf-1" })
  m.txConfirmationUpdateMany.mockResolvedValue({ count: 1 })
  m.txEventLimitFindFirst.mockResolvedValue(null)
  m.txEventPlaceFindMany.mockResolvedValue([])
  m.readWorkloadGate.mockResolvedValue({ kind: "off" })
  m.enqueueNotifications.mockResolvedValue(["out-1"])
  m.sendNotification.mockResolvedValue({ ok: true })
  m.sendSignupNotice.mockResolvedValue(undefined)
  m.queueAddedShiftsConfirmation.mockResolvedValue(null)
  m.promoteNextInWaitlist.mockResolvedValue(false)
  m.logEvent.mockResolvedValue("log-1")
  m.reportError.mockImplementation(() => () => undefined)
})

afterEach(() => {
  lockedRef.current?.reset()
})

describe("POST /api/public/registrations — request, validation, and early refusals (#1703)", () => {
  it("returns 429 with Retry-After when the IP exceeds the registration rate limit", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.eventFindFirst.mockResolvedValue(null)
    const fixedIp = `rl-ip-${Math.random()}`
    for (let i = 0; i < 20; i++) {
      const res = await POST(makeRequest(VALID_BODY, { "x-forwarded-for": fixedIp }))
      expect(res.status).toBe(404)
    }
    const blocked = await POST(makeRequest(VALID_BODY, { "x-forwarded-for": fixedIp }))
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("Retry-After")).toBeTruthy()
    expect(await blocked.json()).toEqual({ error: "Trop de tentatives. Réessaie dans quelques minutes.", refusal: { code: "tooMany" } })
  })

  it("returns 400 when the body is invalid JSON or not an object", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    for (const raw of ["not json{", JSON.stringify("just-a-string"), JSON.stringify(null)]) {
      const res = await POST(makeRequest(raw))
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: "Quelque chose n'a pas marché. Recharge la page, puis réessaie.", refusal: { code: "unreadable" } })
    }
  })

  it("scopes the event lookup by x-org-slug and returns 404 when not found", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.eventFindFirst.mockResolvedValue(null)
    const res = await POST(makeRequest(VALID_BODY, { "x-org-slug": "autre-org" }))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: "Événement introuvable", refusal: { code: "notFound" } })
    expect(m.eventFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: "evt-1",
        publicStatus: "published",
        organization: expect.objectContaining({ slug: "autre-org" }),
      }),
    }))
  })

  it("refuses early with 409 before the transaction when a shift is already past", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const { prisma } = await import("@/lib/prisma")
    setupShifts([SHIFT({ date: new Date("2020-07-04T00:00:00Z") })])
    const res = await POST(makeRequest())
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain("terminé")
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it("refuses early with 409 before the transaction when a shift is full without waitlist", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const { prisma } = await import("@/lib/prisma")
    setupShifts([SHIFT({ capacity: 1, waitlistEnabled: false, registrations: [{ id: "r1" }] })])
    const res = await POST(makeRequest())
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ fullShiftId: "s1" })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it("ignores a concurrent P2002 on charterVersion.upsert and rethrows non-unique errors", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.charterUpsert.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }))
    const okRes = await POST(makeRequest())
    expect(okRes.status).toBe(201)

    m.charterUpsert.mockRejectedValueOnce(new Error("db down"))
    await expect(POST(makeRequest())).rejects.toThrow("db down")
  })
})

describe("POST /api/public/registrations — shift share link and reserved answer edge cases (#1703)", () => {
  it("refuses a shift-share link before the event registration window opens", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.shiftShareLinkFindFirst.mockResolvedValue({ id: "link-1", shiftId: "s1", acceptsAfterClose: true })
    m.eventFindFirst.mockResolvedValue(EVENT({ registrationOpensAt: new Date("2099-01-01T00:00:00Z") }))
    const res = await POST(makeRequest({ ...VALID_BODY, shiftLinkCode: "abcd2345" }))
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain("ouvrent le")
  })

  it("refuses under lock when the shift referenced by a share link starts before the transaction commits", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.shiftShareLinkFindFirst.mockResolvedValue({ id: "link-1", shiftId: "s1", acceptsAfterClose: false })
    lockedRef.current!.override("s1", { date: new Date("2020-07-04T00:00:00Z") })
    const res = await POST(makeRequest({ ...VALID_BODY, shiftLinkCode: "abcd2345" }))
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain("déjà commencé")
  })

})

describe("POST /api/public/registrations — inactive reserved questions (#1774)", () => {
  it("uses an archived question's label in the refusal and reports the inactive condition", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const logged = vi.fn()
    m.reportError.mockReturnValue(logged)
    m.questionFindMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "q-archived", label: "Permis de conduire ?" }])
    setupShifts([SHIFT({ reservedQuestionId: "q-archived", reservedAnswers: ["Oui"] })])

    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const data = await res.json()
    expect(data.error).toContain("Permis de conduire ?")
    expect(data.questionErrors[0].message).toContain("Permis de conduire ?")
    expect(data.error).not.toContain("q-archived")
    expect(m.questionFindMany).toHaveBeenLastCalledWith({
      where: { eventId: "evt-1", id: { in: ["q-archived"] } },
      select: { id: true, label: true },
    })
    expect(m.reportError).toHaveBeenCalledWith("registration.reserved_question_inactive")
    expect(logged).toHaveBeenCalledWith(expect.any(Error))
  })

  it("uses a generic message and reports when the reserved question no longer exists", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const logged = vi.fn()
    m.reportError.mockReturnValue(logged)
    setupShifts([SHIFT({ reservedQuestionId: "q-missing", reservedAnswers: ["Oui"] })])

    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const data = await res.json()
    expect(data.reservedAnswerShiftIds).toEqual(["s1"])
    expect(data.error).toContain("question qui n’est plus disponible")
    // The sentence does not name the accepted answers: neither does the code (#648).
    expect(data.refusal).toEqual({ code: "conditions", conditions: [{ question: null }] })
    expect(data.questionErrors[0]).toMatchObject({
      questionId: "q-missing",
      message: expect.stringContaining("question qui n’est plus disponible"),
    })
    expect(data.error).not.toContain("q-missing")
    expect(data.questionErrors[0].message).not.toContain("q-missing")
    expect(m.reportError).toHaveBeenCalledWith("registration.reserved_question_inactive")
    expect(logged).toHaveBeenCalledWith(expect.any(Error))
  })
})

describe("POST /api/public/registrations — email confirmation edge paths (#1703)", () => {
  it("rate-limits unowned submissions per address/event/IP with 429 and Retry-After", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.eventFindFirst.mockResolvedValue(EVENT({ requireEmailConfirmation: true }))
    const fixedIp = `addr-ip-${Math.random()}`
    const email = `flood-${Math.random()}@example.org`
    for (let i = 0; i < SIGNUP_ADDRESS_LIMIT.max; i++) {
      const res = await POST(makeRequest({ ...VALID_BODY, email }, { "x-forwarded-for": fixedIp }))
      expect(res.status).toBe(201)
    }
    const blocked = await POST(makeRequest({ ...VALID_BODY, email }, { "x-forwarded-for": fixedIp }))
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("Retry-After")).toBeTruthy()
    expect(await blocked.json()).toEqual({ error: "Trop de demandes pour cette adresse. Réessaie dans une heure.", refusal: { code: "tooManyAddress" } })
  })

  it("stores custom answers, logs groupLink, promotes released shifts, and falls back to locale deadline label", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.eventFindFirst.mockResolvedValue(EVENT({ requireEmailConfirmation: true }))
    m.groupLinkFindFirst.mockResolvedValue({ id: "grp-1", name: "Équipe Nord" })
    m.questionFindMany.mockResolvedValue([
      { id: "q1", label: "Taille", type: "single", options: ["M", "L"], required: true, minValue: null, maxValue: null, parentId: null, showIfValues: null, displayScope: "all", displayRoleNames: [] },
    ])
    m.txConfirmationFindFirst.mockResolvedValue({ id: "prev-conf", registrations: [{ id: "prev-reg", shiftId: "s-old" }], waitlistShiftIds: [] })
    m.confirmationDeadlineLabel.mockReturnValue(null)
    const res = await POST(makeRequest({ ...VALID_BODY, groupCode: "abcdefgh", answers: { q1: "M" } }))
    expect(res.status).toBe(201)
    expect(m.txConfirmationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        groupLinkId: "grp-1",
        answers: { q1: ["M"] },
      }),
    }))
    expect(m.logEvent).toHaveBeenCalledWith(expect.objectContaining({
      action: "registration.confirmation_requested",
      changes: expect.objectContaining({ groupLink: { from: null, to: "Équipe Nord" } }),
    }))
    expect(m.promoteNextInWaitlist).toHaveBeenCalledWith("s-old")
  })

  it("returns emailConfirmationAnswer when an unowned pending confirmation hits an existing-member conflict", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.eventFindFirst.mockResolvedValue(EVENT({ requireEmailConfirmation: true }))
    m.volFindFirst.mockResolvedValue({ id: "vol-owner" })
    m.txRegFindFirst.mockImplementation(async (args?: { where?: { shiftId?: unknown } }) => (
      args?.where?.shiftId ? { shift: { label: "Bar" } } : { editTokenHash: "h", editTokenLegacy: "owner-tok", editTokenEnc: null }
    ))
    const res = await POST(makeRequest())
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({
      success: true,
      editToken: null,
      received: true,
      emailConfirmation: true,
      confirmationHeld: 1,
    })
    expect(m.txConfirmationCreate).not.toHaveBeenCalled()
    expect(m.deliverAfterResponse).toHaveBeenCalled()
  })
})

describe("POST /api/public/registrations — workload protection branches (#1703)", () => {
  it("refuses an unproven submission with detailed findings when the selected shifts alone break the policy", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.readWorkloadGate.mockResolvedValue({ kind: "on", policy: WORKLOAD_POLICY })
    const s1 = SHIFT({ id: "s1", startTime: "08:00", endTime: "11:00" })
    const s2 = SHIFT({ id: "s2", label: "Cuisine", roleName: "Cuisine", startTime: "11:10", endTime: "14:00" })
    setupShifts([s1, s2])
    const res = await POST(makeRequest({ ...VALID_BODY, shiftIds: ["s1", "s2"] }))
    expect(res.status).toBe(409)
    const data = await res.json()
    expect(data.code).toBe("workload")
    expect(data.error).toContain("ton programme serait trop chargé")
    expect(data.workload.length).toBeGreaterThan(0)
  })

  it("withholds workload findings that depend on private limits without proof of the address", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.readWorkloadGate.mockResolvedValue({ kind: "on", policy: WORKLOAD_POLICY })
    const privateFinding: WorkloadFinding = {
      rule: "continuous",
      serviceDay: "2030-07-04",
      start: Date.parse("2030-07-04T08:00:00Z"),
      end: Date.parse("2030-07-04T13:00:00Z"),
      minutes: 300,
      limit: 240,
      shiftIds: ["s1"],
      scope: "personal",
    }
    m.judgeDutyChange.mockReturnValueOnce({
      ok: false,
      reason: "findings",
      findings: [privateFinding],
      policy: WORKLOAD_POLICY,
      before: [],
      after: [],
    })

    const res = await POST(makeRequest())
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: frenchWorkload("refusal.private"), code: "workload", workload: [], refusal: { code: "workload", reason: "private" } })
  })

  it("names a field it cannot read in the person's words, never the schema's", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    for (const [over, field, sentence] of [
      [{ email: "lea@exemple" }, "email", "L'adresse email n'est pas valide (exemple : nom@domaine.ch)."],
      [{ birthDate: "2999-01-01" }, "birthDate", "La date de naissance n'est pas valide. Vérifie l'année."],
    ] as const) {
      const res = await POST(makeRequest({ ...VALID_BODY, ...over }))
      expect(res.status).toBe(400)
      expect(await res.json()).toMatchObject({ error: sentence, refusal: { code: "invalid", field } })
    }
  })

  it("refuses, saying the protection is incomplete, when the event workload gate is incomplete", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.readWorkloadGate.mockResolvedValue({ kind: "incomplete" })
    const res = await POST(makeRequest())
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({
      error: frenchWorkload("incomplete"),
      code: "workload",
      workload: [frenchWorkload("incomplete")],
      refusal: { code: "workload", reason: "incomplete" },
    })
  })

  it("treats an unproven conflict against the volunteer's existing schedule as notRecorded and notifies the owner", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.readWorkloadGate.mockResolvedValue({ kind: "on", policy: WORKLOAD_POLICY })
    m.volFindFirst.mockResolvedValue({ id: "vol-owner" })
    m.txRegFindMany.mockResolvedValue([
      {
        shift: {
          id: "s-held", label: "Accueil", status: "open", date: new Date("2030-07-04T00:00:00Z"),
          startTime: "08:00", endTime: "10:00", mealOnTheGo: false, placeId: null,
        },
      },
    ])
    // 10:00-13:00 immediately after 08:00-10:00 exceeds maxContinuousMinutes (4h).
    setupShifts([SHIFT({ id: "s1", startTime: "10:00", endTime: "13:00" })])
    m.txRegFindFirst.mockImplementation(async (args: { where?: { shiftId?: unknown } }) => (
      args?.where?.shiftId ? null : { editTokenHash: "h", editTokenLegacy: "owner-tok", editTokenEnc: null }
    ))
    const res = await POST(makeRequest())
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ success: true, editToken: null, linkSentByEmail: true, received: true })
    expect(m.txRegCreate).not.toHaveBeenCalled()
    expect(m.enqueueNotifications).toHaveBeenCalledWith(
      [expect.objectContaining({ kind: "registration_link_resend", data: expect.objectContaining({ editToken: "owner-tok" }) })],
      expect.anything(),
      expect.anything(),
    )
  })

  it("refuses a proven submission with 409 when combined schedule exceeds the workload policy", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.readWorkloadGate.mockResolvedValue({ kind: "on", policy: WORKLOAD_POLICY })
    m.volFindFirst.mockResolvedValue({ id: "vol-owner" })
    m.inviteFindFirst.mockResolvedValue({ id: "inv-1" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-owner", erasedAt: null, email: "lea@example.org" }])
    m.txRegFindMany.mockResolvedValue([
      {
        shift: {
          id: "s-held", label: "Accueil", status: "open", date: new Date("2030-07-04T00:00:00Z"),
          startTime: "08:00", endTime: "10:00", mealOnTheGo: false, placeId: null,
        },
      },
    ])
    setupShifts([SHIFT({ id: "s1", startTime: "10:00", endTime: "13:00" })])
    const res = await POST(makeRequest({ ...VALID_BODY, inviteToken: "inv-tok" }))
    expect(res.status).toBe(409)
    const data = await res.json()
    expect(data.code).toBe("workload")
    expect(data.error).toContain("ton programme serait trop chargé")
  })
})

describe("POST /api/public/registrations — grouped confirmation, personal updates, and follow-up answers (#1703)", () => {
  it("queues a grouped added-shifts confirmation and delivers its outbox id when due immediately", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.volFindFirst.mockResolvedValue({ id: "vol-1" })
    m.inviteFindFirst.mockResolvedValue({ id: "inv-1" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-1", erasedAt: null, email: "lea@example.org" }])
    m.txRegFindMany.mockResolvedValue([
      {
        status: "active",
        shift: { id: "s-existing", label: "Accueil", date: new Date("2030-07-04T00:00:00Z"), startTime: "18:00", endTime: "20:00" },
      },
    ])
    m.queueAddedShiftsConfirmation.mockResolvedValue("out-grouped-1")
    const res = await POST(makeRequest({ ...VALID_BODY, inviteToken: "inv-tok", birthDate: "1995-05-10" }))
    expect(res.status).toBe(201)
    expect(m.txVolUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ birthDate: new Date("1995-05-10") }),
    }))
    expect(m.queueAddedShiftsConfirmation).toHaveBeenCalled()
    expect(m.deliverAfterResponse).toHaveBeenCalledWith(expect.arrayContaining(["out-1", "out-grouped-1"]))
  })

  it("updates firstName, lastName, and phone across volunteer and live registrations from a personal link", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.volFindFirst.mockResolvedValue({ id: "vol-1" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-1", erasedAt: null, email: "lea@example.org" }])
    m.regFindFirst.mockResolvedValue({
      volunteerId: "vol-1",
      phone: "0790000000",
      volunteer: { firstName: "Ancien", lastName: "Nom", phone: "0790000000" },
    })
    m.regFindMany.mockImplementation(async (args?: { select?: { phone?: boolean } }) => (
      args?.select?.phone ? [{ phone: "0790000000", shift: { roleName: "Bar" } }] : []
    ))
    m.txRegFindFirst.mockImplementation(async (args?: { where?: { shiftId?: unknown } }) => (
      args?.where?.shiftId ? null : { id: "reg-link" }
    ))
    const res = await POST(makeRequest({
      ...VALID_BODY,
      firstName: "Nouveau",
      lastName: "Patronyme",
      phone: "0791234567",
      personalToken: "personal-tok",
    }))
    expect(res.status).toBe(201)
    expect(m.txVolUpdate).toHaveBeenCalledWith({
      where: { id: "vol-1" },
      data: { firstName: "Nouveau", lastName: "Patronyme", phone: "0791234567" },
    })
    expect(m.txRegUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ volunteerId: "vol-1", eventId: "evt-1" }),
      data: { phone: "0791234567" },
    }))
    expect((await res.json()).updated).toEqual({ contact: ["firstName", "lastName", "phone"], answers: 0 })
  })

  it("checks stored parent answers when an unproven submission adds a missing follow-up answer", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.volFindFirst.mockResolvedValue({ id: "vol-1" })
    m.questionFindMany.mockResolvedValue([
      { id: "q-parent", label: "Permis ?", type: "single", options: ["Oui", "Non"], required: false, minValue: null, maxValue: null, parentId: null, showIfValues: null, displayScope: "all", displayRoleNames: [] },
      { id: "q-child", label: "Catégorie ?", type: "text", options: [], required: false, minValue: null, maxValue: null, parentId: "q-parent", showIfValues: ["Oui"], displayScope: "all", displayRoleNames: [] },
    ])
    m.txAnswerFindMany.mockResolvedValue([{ questionId: "q-parent", values: ["Oui"] }])
    const res = await POST(makeRequest({ ...VALID_BODY, answers: { "q-parent": "Oui", "q-child": "B" } }))
    expect(res.status).toBe(201)
    expect(m.txAnswerFindMany).toHaveBeenCalled()
    expect(m.txAnswerCreateMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        { questionId: "q-parent", eventId: "evt-1", volunteerId: "vol-1", values: ["Oui"] },
        { questionId: "q-child", eventId: "evt-1", volunteerId: "vol-1", values: ["B"] },
      ]),
      skipDuplicates: true,
    })
  })

  it("sets onWaitlist=false and logs registration.requested when a mixed signup includes waitlist and approval shifts", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.volFindFirst.mockResolvedValue({ id: "vol-1" })
    m.inviteFindFirst.mockResolvedValue({ id: "inv-1" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-1", erasedAt: null, email: "lea@example.org" }])
    const sWait = SHIFT({ id: "s-wait", capacity: 1, waitlistEnabled: true, registrations: [{ id: "r0" }] })
    const sReq = SHIFT({ id: "s-req", label: "Accueil", roleName: "Accueil", requiresApproval: true, startTime: "14:00", endTime: "16:00" })
    setupShifts([sWait, sReq])
    m.txRegCount.mockImplementation(async (args: { where: { shiftId: string } }) => (args.where.shiftId === "s-wait" ? 1 : 0))
    const res = await POST(makeRequest({ ...VALID_BODY, shiftIds: ["s-wait", "s-req"], inviteToken: "inv-tok" }))
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({
      onWaitlist: false,
      waitlistShifts: 1,
      requestedShifts: 1,
      activeShifts: 0,
      confirmationMessage: null,
    })
    expect(m.logEvent).toHaveBeenCalledWith(expect.objectContaining({ action: "registration.waitlist_joined" }))
    expect(m.logEvent).toHaveBeenCalledWith(expect.objectContaining({ action: "registration.requested" }))
  })
})

describe("POST /api/public/registrations — retries, P2002 recovery, and alreadyRegistered edges (#1703)", () => {
  it("retries without matchId when an unproven volunteer record lost its email before the lock", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.volFindFirst.mockResolvedValue({ id: "vol-moved" })
    m.txQueryRaw
      .mockResolvedValueOnce([{ id: "vol-moved", erasedAt: null, email: "other@example.org" }])
      .mockResolvedValueOnce([{ id: "vol-new", erasedAt: null, email: "lea@example.org" }])
    const res = await POST(makeRequest())
    expect(res.status).toBe(201)
    expect(m.txRegCreate).toHaveBeenCalledTimes(1)
  })

  it("handles DuplicateError under lock for a proven request and logs sendNotification failures in alreadyRegistered", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.volFindFirst.mockResolvedValue({ id: "vol-dup" })
    m.inviteFindFirst.mockResolvedValue({ id: "inv-1" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-dup", erasedAt: null, email: "lea@example.org" }])
    m.txRegFindFirst.mockImplementation(async (args?: { where?: { shiftId?: unknown } }) => (
      args?.where?.shiftId ? { shift: { label: "Bar" } } : { editTokenHash: "h", editTokenLegacy: "owner-tok", editTokenEnc: null }
    ))
    m.regFindFirst
      .mockResolvedValueOnce(null) // COMMITTED_STATUSES lookup -> none
      .mockResolvedValueOnce({ // LIVE_STATUSES fallback (e.g. waitlisted)
        editTokenLegacy: "wait-tok",
        editTokenEnc: null,
        volunteer: { firstName: "Léa", lastName: "Martin", email: "lea@example.org" },
        event: { title: "Festival", organizationId: "org-a", organization: { slug: "asso" } },
      })
    const logged = vi.fn()
    m.reportError.mockReturnValue(logged)
    m.sendNotification.mockRejectedValueOnce(new Error("smtp down"))
    const res = await POST(makeRequest({ ...VALID_BODY, inviteToken: "inv-tok" }))
    expect(res.status).toBe(409)
    expect(logged).toHaveBeenCalled()
    expect(m.regUpdateMany).not.toHaveBeenCalled()
  })

  it("throttles reg-link-resend in alreadyRegistered after 3 resends per hour", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const volId = `vol-throttle-${Math.random()}`
    m.volFindFirst.mockResolvedValue({ id: volId })
    m.inviteFindFirst.mockResolvedValue({ id: "inv-1" })
    m.txQueryRaw.mockResolvedValue([{ id: volId, erasedAt: null, email: "lea@example.org" }])
    m.txRegFindFirst.mockImplementation(async (args?: { where?: { shiftId?: unknown } }) => (
      args?.where?.shiftId ? { shift: { label: "Bar" } } : { id: "inv-1" }
    ))
    m.regFindFirst.mockResolvedValue({
      editTokenLegacy: "tok-1",
      editTokenEnc: null,
      volunteer: { firstName: "Léa", lastName: "Martin", email: "lea@example.org" },
      event: { title: "Festival", organizationId: "org-a", organization: { slug: "asso" } },
    })
    for (let i = 0; i < 4; i++) {
      const res = await POST(makeRequest({ ...VALID_BODY, inviteToken: "inv-tok" }))
      expect(res.status).toBe(409)
    }
    expect(m.sendNotification).toHaveBeenCalledTimes(3)
    expect(m.regUpdateMany).toHaveBeenCalledTimes(3)
  })

  it("refuses a P2002 collision when no owner is found", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const p2002 = Object.assign(new Error("unique"), { code: "P2002" })
    m.txRegCreate.mockRejectedValueOnce(p2002)
    m.volFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    const noOwnerRes = await POST(makeRequest())
    expect(noOwnerRes.status).toBe(409)
  })

  it("retries after the first P2002 collision when email confirmation is enabled", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const p2002 = Object.assign(new Error("unique"), { code: "P2002" })
    m.eventFindFirst.mockResolvedValue(EVENT({ requireEmailConfirmation: true }))
    m.txRegCreate.mockRejectedValueOnce(p2002)
    m.volFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "vol-raced" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-raced", erasedAt: null, email: "lea@example.org" }])
    const retryRes = await POST(makeRequest())
    expect(retryRes.status).toBe(201)
  })

  it("sends an email-confirmation notice when P2002 retries are exhausted", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    const p2002 = Object.assign(new Error("unique"), { code: "P2002" })
    m.eventFindFirst.mockResolvedValue(EVENT({ requireEmailConfirmation: true }))
    m.txRegCreate.mockRejectedValue(p2002)
    m.volFindFirst.mockResolvedValue({ id: "vol-raced" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-raced", erasedAt: null, email: "lea@example.org" }])
    const exhaustedConfirmRes = await POST(makeRequest())
    expect(exhaustedConfirmRes.status).toBe(201)
    expect(await exhaustedConfirmRes.json()).toMatchObject({ success: true, emailConfirmation: true, received: true })
    expect(m.sendSignupNotice).toHaveBeenCalledWith({ volunteerId: "vol-raced", eventId: "evt-1", conflict: { kind: "duplicate", shift: null } })
  })

  it("sends an owner notice when P2002 retries are exhausted without email confirmation", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.eventFindFirst.mockResolvedValue(EVENT({ requireEmailConfirmation: false }))
    const p2002 = Object.assign(new Error("unique"), { code: "P2002" })
    m.txRegCreate.mockRejectedValue(p2002)
    m.volFindFirst.mockResolvedValue({ id: "vol-raced" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-raced", erasedAt: null, email: "lea@example.org" }])
    const exhaustedPlainRes = await POST(makeRequest())
    expect(exhaustedPlainRes.status).toBe(201)
    expect(await exhaustedPlainRes.json()).toEqual({ success: true, editToken: null, linkSentByEmail: true, received: true })
    expect(m.sendSignupNotice).toHaveBeenCalledWith({ volunteerId: "vol-raced", eventId: "evt-1", conflict: { kind: "duplicate", shift: null } })
  })

  it("verifies inviteToken lookup uses hashToken when proving ownership", async () => {
    const { POST } = await import("@/app/api/public/registrations/route")
    m.volFindFirst.mockResolvedValue({ id: "vol-1" })
    m.inviteFindFirst.mockResolvedValue({ id: "inv-1" })
    m.txQueryRaw.mockResolvedValue([{ id: "vol-1", erasedAt: null, email: "lea@example.org" }])
    const res = await POST(makeRequest({ ...VALID_BODY, inviteToken: "raw-invite" }))
    expect(res.status).toBe(201)
    expect(m.inviteFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tokenHash: hashToken("raw-invite"), eventId: "evt-1" }),
    }))
  })
})
