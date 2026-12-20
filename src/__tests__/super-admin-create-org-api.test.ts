import { describe, it, expect, vi, beforeEach } from "vitest"

// #1067: an organization created by the super admin gets its first administrator's address as
// reply-to, while keeping both grants (#810) set at once as before.

const requireSuperAdminMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireSuperAdmin: requireSuperAdminMock }))

const orgFindUnique = vi.hoisted(() => vi.fn())
const orgCreate = vi.hoisted(() => vi.fn())
const adminFindUnique = vi.hoisted(() => vi.fn())
const slugHistoryFindFirst = vi.hoisted(() => vi.fn())
const db = { organization: { findUnique: orgFindUnique, create: orgCreate }, adminUser: { findUnique: adminFindUnique }, orgSlugHistory: { findFirst: slugHistoryFindFirst } }

function post(body: unknown) {
  return new Request("http://localhost/api/super-admin/organizations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
}

describe("POST /api/super-admin/organizations", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireSuperAdminMock.mockResolvedValue({ db })
    orgFindUnique.mockResolvedValue(null)
    slugHistoryFindFirst.mockResolvedValue(null)
    adminFindUnique.mockResolvedValue(null)
    orgCreate.mockResolvedValue({ id: "org-1", name: "Fête", slug: "fete", active: true, createdAt: new Date() })
  })

  it("sets the reply-to address to the first administrator's email", async () => {
    const { POST } = await import("@/app/api/super-admin/organizations/route")
    const res = await POST(post({ name: "Fête", adminEmail: " Owner@Fete.CH ", adminName: "Camille" }))
    expect(res.status).toBe(201)
    const data = orgCreate.mock.calls[0][0].data
    expect(data.replyToEmail).toBe("owner@fete.ch")
    expect(data.admins.create.email).toBe("owner@fete.ch")
    expect(data.publicationApprovedAt).toBeInstanceOf(Date)
    expect(data.outboundEmailApprovedAt).toBeInstanceOf(Date)
  })

  it("creates nothing when the administrator's address is taken", async () => {
    adminFindUnique.mockResolvedValue({ id: "adm-1" })
    const { POST } = await import("@/app/api/super-admin/organizations/route")
    const res = await POST(post({ name: "Fête", adminEmail: "owner@fete.ch", adminName: "Camille" }))
    expect(res.status).toBe(409)
    expect(orgCreate).not.toHaveBeenCalled()
  })

  it.each([
    ["Fête d'été", "fete-d-ete"],
    ["Œuvre", "uvre"],
    ["straße", "stra-e"],
    ["İstanbul", "istanbul"],
    // A name that gives no slug takes the default one (#1791), never an empty subdomain.
    ["!!! --- ???", "association"],
    ["--foo--bar--", "foo-bar"],
    ["🎉 Fête 🎪", "fete"],
    ["🎉🎪✨", "association"],
    ["a".repeat(39), "a".repeat(39)],
    ["a".repeat(40), "a".repeat(40)],
    ["a".repeat(41), "a".repeat(41)],
    ["a".repeat(59), "a".repeat(59)],
    ["a".repeat(60), "a".repeat(60)],
    ["a".repeat(61), "a".repeat(60)],
    [`${"a".repeat(39)} b`, `${"a".repeat(39)}-b`],
    [`${"a".repeat(59)} b`, "a".repeat(59)],
    [
      "Association de bénévoles du festival d'été de Saint-Légier et environs du lac",
      "association-de-benevoles-du-festival-d-ete-de-saint-legier-e",
    ],
    ["éèêàù", "eeeau"],
    ["\u0301\u0302\u0308", "association"],
    ["a^b", "a-b"],
  ])("derives slug %j → %j", async (name, expectedSlug) => {
    const { POST } = await import("@/app/api/super-admin/organizations/route")
    const res = await POST(post({ name, adminEmail: "owner@example.org", adminName: "Camille" }))
    expect(res.status).toBe(201)
    expect(orgCreate.mock.calls[0][0].data.slug).toBe(expectedSlug)
  })

  it("never takes an address another organisation used to have, nor a taken one (#1791)", async () => {
    slugHistoryFindFirst.mockImplementation(async ({ where }: { where: { slug: string } }) => (where.slug === "fete" ? { id: "h1" } : null))
    orgFindUnique.mockImplementation(async ({ where }: { where: { slug: string } }) => (where.slug === "fete-1" ? { id: "org-x" } : null))
    const { POST } = await import("@/app/api/super-admin/organizations/route")
    expect((await POST(post({ name: "Fête", adminEmail: "owner@example.org", adminName: "Camille" }))).status).toBe(201)
    expect(orgCreate.mock.calls[0][0].data.slug).toBe("fete-2")
  })

  it("refuses an empty organization name before slugifying", async () => {
    const { POST } = await import("@/app/api/super-admin/organizations/route")
    const res = await POST(post({ name: "", adminEmail: "owner@example.org", adminName: "Camille" }))
    expect(res.status).toBe(400)
    expect(orgCreate).not.toHaveBeenCalled()
  })
})
