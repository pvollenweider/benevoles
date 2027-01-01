import { describe, it, expect, vi, beforeEach } from "vitest"
import { isPublishing, publishBlocker, PUBLISH_WITHOUT_SHIFT_ERROR } from "@/lib/event-publish"

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))
vi.mock("@/lib/event-log", () => ({ logEvent: vi.fn(), adminActor: () => ({ type: "admin", id: "a" }), diffFields: () => null }))
vi.mock("@/lib/org-log", () => ({ diffFields: () => null }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
// New dates of a protected event are judged under the workload lock (#1171, lot 2; Postgres: workload-policy.int.test.ts).
const datesCheck = vi.hoisted(() => vi.fn(async (): Promise<unknown[]> => []))
vi.mock("@/lib/workload-policy-data", async (orig) => ({ ...(await orig<typeof import("@/lib/workload-policy-data")>()), eventDatesWorkloadCheck: datesCheck }))

// Publication needs at least one live shift, enforced by the API for every interface.
describe("publishBlocker", () => {
  it("blocks without a live shift, allows otherwise", async () => {
    const db = { shift: { count: vi.fn().mockResolvedValue(0) } }
    expect(await publishBlocker(db, "e")).toBe(PUBLISH_WITHOUT_SHIFT_ERROR())
    expect(db.shift.count).toHaveBeenCalledWith({ where: { eventId: "e", status: { not: "cancelled" } } })
    db.shift.count.mockResolvedValue(2)
    expect(await publishBlocker(db, "e")).toBeNull()
    expect(isPublishing("draft", "published")).toBe(true)
    expect(isPublishing("published", "published")).toBe(false)
    expect(isPublishing("published", "draft")).toBe(false)
  })
})

describe("PATCH /api/admin/events/[id] — publication rule", () => {
  const update = vi.fn()
  const count = vi.fn()
  const patch = (body: unknown) =>
    new Request("http://localhost/api/admin/events/evt-a", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const params = { params: Promise.resolve({ id: "evt-a" }) }

  beforeEach(() => {
    vi.clearAllMocks()
    update.mockImplementation(async ({ data }: { data: object }) => ({ id: "evt-a", publicStatus: "draft", ...data }))
    requireOrgSessionMock.mockResolvedValue({
      db: {
        event: { findFirst: vi.fn().mockResolvedValue({ id: "evt-a", title: "F", publicStatus: "draft", startDate: new Date(), endDate: new Date(), publicInstructions: null, remindersEnabled: true, requirePhone: false, organization: { timeZone: null, publicationApprovedAt: new Date("2026-01-01T00:00:00Z") } }), update },
        shift: { count },
      },
      organizationId: "org-a", session: {},
    })
  })

  // #810: an organisation awaiting validation prepares everything but publishes nothing.
  it("refuses to publish for an organisation awaiting validation, whatever the shifts, nothing saved", async () => {
    count.mockResolvedValue(3)
    requireOrgSessionMock.mockResolvedValue({
      db: {
        event: { findFirst: vi.fn().mockResolvedValue({ id: "evt-a", title: "F", publicStatus: "draft", startDate: new Date(), endDate: new Date(), publicInstructions: null, remindersEnabled: true, requirePhone: false, organization: { timeZone: null, publicationApprovedAt: null } }), update },
        shift: { count },
      },
      organizationId: "org-a", session: {},
    })
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    const res = await PATCH(patch({ publicStatus: "published" }), params)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: "Votre espace est en attente de validation : la publication sera possible dès qu'il sera activé. Vous recevrez un email.", code: "publication_pending" })
    expect(update).not.toHaveBeenCalled()
    // Other edits still go through.
    const edit = await PATCH(patch({ title: "Fête 2027" }), params)
    expect(edit.status).toBe(200)
  })

  it("answers 409 with the rule when publishing an event without shifts, and nothing is saved", async () => {
    count.mockResolvedValue(0)
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    const res = await PATCH(patch({ publicStatus: "published" }), params)
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(PUBLISH_WITHOUT_SHIFT_ERROR())
    expect(update).not.toHaveBeenCalled()
  })

  it("publishes once a shift exists, and never blocks other edits", async () => {
    count.mockResolvedValue(1)
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    expect((await PATCH(patch({ publicStatus: "published" }), params)).status).toBe(200)
    count.mockResolvedValue(0)
    expect((await PATCH(patch({ title: "Nouveau titre" }), params)).status).toBe(200)
    expect((await PATCH(patch({ publicStatus: "draft" }), params)).status).toBe(200)
  })

  it("keeps internal error details out of the response", async () => {
    count.mockResolvedValue(1)
    update.mockRejectedValue(new Error("PrismaClientKnownRequestError: relation \"Event\" violates constraint"))
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    const res = await PATCH(patch({ title: "x" }), params)
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body).toEqual({ error: "Erreur serveur" })
  })
})

describe("POST /api/admin/events — always a listed draft", () => {
  it("ignores any requested status and creates a listed draft", async () => {
    const create = vi.fn().mockImplementation(async ({ data }: { data: object }) => ({ id: "e", ...data }))
    requireOrgSessionMock.mockResolvedValue({ db: { organization: { findUnique: vi.fn().mockResolvedValue({ shiftRosterDefault: true }) }, event: { findFirst: vi.fn().mockResolvedValue(null), create } }, organizationId: "org-a", session: {} })
    const { POST } = await import("@/app/api/admin/events/route")
    for (const publicStatus of ["published", "archived"]) {
      const res = await POST(new Request("http://localhost/api/admin/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "F", startDate: "2026-07-04", endDate: "2026-07-04", publicStatus }) }))
      expect(res.status).toBe(201)
      expect(create.mock.calls.at(-1)![0].data).toMatchObject({ publicStatus: "draft", isListed: true })
    }
  })
})

// Dates are the API's to check (audit): a real day, and a period that stays in order.
describe("PATCH /api/admin/events/[id] — dates", () => {
  const update = vi.fn()
  const patch = (body: unknown) =>
    new Request("http://localhost/api/admin/events/evt-a", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const params = { params: Promise.resolve({ id: "evt-a" }) }
  const accessUpdateMany = vi.fn<(args: { where: { eventId: string; revokedAt: null; expiresAt: { gt: Date } }; data: { expiresAt: Date } }) => Promise<{ count: number }>>(async () => ({ count: 0 }))

  beforeEach(() => {
    vi.clearAllMocks()
    update.mockImplementation(async ({ data }: { data: object }) => ({ id: "evt-a", publicStatus: "draft", ...data }))
    datesCheck.mockResolvedValue([])
    const db: Record<string, unknown> = {
      event: { findFirst: vi.fn().mockResolvedValue({ id: "evt-a", title: "F", publicStatus: "draft", startDate: new Date("2026-07-04T00:00:00Z"), endDate: new Date("2026-07-05T00:00:00Z"), publicInstructions: null, remindersEnabled: true, requirePhone: false, organization: { timeZone: null, publicationApprovedAt: new Date("2026-01-01T00:00:00Z") } }), update },
      // No live shift outside the new dates (#1786).
      shift: { count: vi.fn().mockResolvedValue(1), findMany: vi.fn().mockResolvedValue([]) },
      adminEventAccess: { updateMany: accessUpdateMany },
    }
    db.$transaction = (fn: (tx: unknown) => unknown) => fn(db)
    requireOrgSessionMock.mockResolvedValue({ db, organizationId: "org-a", session: {} })
  })

  it("refuses an unreal day and an end moved before the stored start, and saves nothing", async () => {
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    expect((await PATCH(patch({ startDate: "2026-02-30" }), params)).status).toBe(400)
    const inverted = await PATCH(patch({ endDate: "2026-07-01" }), params)
    expect(inverted.status).toBe(400)
    expect((await inverted.json()).error).toBe("La date de fin ne peut pas précéder la date de début.")
    expect(update).not.toHaveBeenCalled()
    expect((await PATCH(patch({ endDate: "2026-07-04" }), params)).status).toBe(200)
    expect(datesCheck).toHaveBeenCalledWith(expect.anything(), "evt-a", { startDate: "2026-07-04", endDate: "2026-07-04" })
  })

  // A front-desk access stores its end at the invitation: it follows the event's last day.
  it("moves the end of the live front-desk accesses with the event's last day, and only then", async () => {
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    expect((await PATCH(patch({ endDate: "2026-07-06" }), params)).status).toBe(200)
    expect(accessUpdateMany).toHaveBeenCalledOnce()
    const args = accessUpdateMany.mock.calls[0][0]
    expect(args.where).toMatchObject({ eventId: "evt-a", revokedAt: null })
    expect(args.where.expiresAt.gt).toBeInstanceOf(Date)
    // 7 July 2026 06:00 in Zurich (the default zone), i.e. 04:00 UTC.
    expect(args.data).toEqual({ expiresAt: new Date("2026-07-07T04:00:00.000Z") })
    accessUpdateMany.mockClear()
    // The start alone moves: the accesses are left alone.
    expect((await PATCH(patch({ startDate: "2026-07-03" }), params)).status).toBe(200)
    expect(accessUpdateMany).not.toHaveBeenCalled()
  })

  it("leaves the front-desk accesses alone when the new dates are refused", async () => {
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    datesCheck.mockResolvedValue([{ volunteerId: "v", name: "Sami Martin", findings: [], messages: ["x"] }])
    expect((await PATCH(patch({ endDate: "2026-07-10" }), params)).status).toBe(409)
    expect(accessUpdateMany).not.toHaveBeenCalled()
  })

  it("refuses new dates the days-off rule would break, saving nothing, and skips the check when the dates stay", async () => {
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    datesCheck.mockResolvedValue([{ volunteerId: "v", name: "Sami Martin", findings: [], messages: ["Du samedi 4 juillet au vendredi 10 juillet : seulement 1 jour sans mission."] }])
    const res = await PATCH(patch({ endDate: "2026-07-10" }), params)
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body).toMatchObject({ code: "workload", workload: ["Sami Martin : Du samedi 4 juillet au vendredi 10 juillet : seulement 1 jour sans mission."] })
    expect(update).not.toHaveBeenCalled()
    datesCheck.mockClear()
    expect((await PATCH(patch({ endDate: "2026-07-05", title: "G" }), params)).status).toBe(200)
    expect(datesCheck).not.toHaveBeenCalled()
  })
})
