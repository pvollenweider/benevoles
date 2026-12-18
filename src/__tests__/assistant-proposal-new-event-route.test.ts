import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The route that applies a new event an assistant proposed (#1742, lot 5b) runs on the base Prisma
 * client, which does not record the organisation's activity the way the org-scoped client does on
 * every write (#811). The route records it itself (security review of 17 December 2026).
 */

const m = vi.hoisted(() => ({
  apply: vi.fn(),
  touch: vi.fn(),
  guard: vi.fn(),
  ApplyError: class extends Error { constructor(public status: number, message: string, public details?: unknown) { super(message) } },
}))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: m.guard }))
vi.mock("@/lib/prisma", () => ({ prisma: { base: true } }))
vi.mock("@/lib/org-activity", () => ({ touchOrgActivity: m.touch }))
vi.mock("@/lib/mcp-change-apply", () => ({ applyProposal: m.apply, ProposalApplyError: m.ApplyError }))
vi.mock("@/lib/workload-guard", () => ({ ScheduleEditRefusalError: class extends Error {}, scheduleEditRefusalBody: vi.fn() }))

const { POST } = await import("@/app/api/admin/assistant-proposals/[proposalId]/apply/route")

const call = () => POST(
  new Request("http://localhost/api/admin/assistant-proposals/pr-1/apply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ revision: 1, digest: "a".repeat(64), notify: false }) }),
  { params: Promise.resolve({ proposalId: "pr-1" }) },
)

beforeEach(() => {
  vi.clearAllMocks()
  m.guard.mockResolvedValue({ db: {}, organizationId: "org-a", session: { user: { id: "admin-1" } } })
})

describe("POST /api/admin/assistant-proposals/[proposalId]/apply", () => {
  it("records the organisation's activity once the event is created", async () => {
    m.apply.mockResolvedValue({ eventId: "ev-new", eventCreated: true, created: 2, edited: 0, sectors: 0, questions: 0, notified: 0 })
    const res = await call()
    expect(res.status).toBe(200)
    expect(m.apply).toHaveBeenCalledWith({ base: true }, expect.objectContaining({ organizationId: "org-a", eventId: null, proposalId: "pr-1", notify: false }))
    expect(m.touch).toHaveBeenCalledWith("org-a")
  })

  it("records nothing when the proposal is refused", async () => {
    m.apply.mockRejectedValue(new m.ApplyError(409, "Cette proposition ne peut plus être appliquée."))
    const res = await call()
    expect(res.status).toBe(409)
    expect(m.touch).not.toHaveBeenCalled()
  })
})
