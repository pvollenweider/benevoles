import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The route that applies a new event an assistant proposed (#1742, lot 5b). It runs on the
 * organisation's client since #1848: inside that client's transaction the ownership checks see the
 * event created a moment before, and the client records the organisation's activity on its writes
 * (#811), so the route no longer goes through the base client nor records the activity itself.
 */

const m = vi.hoisted(() => ({
  apply: vi.fn(),
  guard: vi.fn(),
  ApplyError: class extends Error { constructor(public status: number, message: string, public details?: unknown) { super(message) } },
}))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: m.guard }))
vi.mock("@/lib/mcp-change-apply", () => ({ applyProposal: m.apply, ProposalApplyError: m.ApplyError }))
vi.mock("@/lib/workload-guard", () => ({ ScheduleEditRefusalError: class extends Error {}, scheduleEditRefusalBody: vi.fn() }))

const { POST } = await import("@/app/api/admin/assistant-proposals/[proposalId]/apply/route")

const call = () => POST(
  new Request("http://localhost/api/admin/assistant-proposals/pr-1/apply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ revision: 1, digest: "a".repeat(64), notify: false }) }),
  { params: Promise.resolve({ proposalId: "pr-1" }) },
)

const db = { scoped: true }

beforeEach(() => {
  vi.clearAllMocks()
  m.guard.mockResolvedValue({ db, organizationId: "org-a", session: { user: { id: "admin-1" } } })
})

describe("POST /api/admin/assistant-proposals/[proposalId]/apply", () => {
  it("applies the proposal with the organisation's client, never the base one (#1848)", async () => {
    m.apply.mockResolvedValue({ eventId: "ev-new", eventCreated: true, created: 2, edited: 0, sectors: 0, questions: 0, notified: 0 })
    const res = await call()
    expect(res.status).toBe(200)
    expect(m.apply.mock.calls[0][0]).toBe(db)
    expect(m.apply).toHaveBeenCalledWith(db, expect.objectContaining({ organizationId: "org-a", eventId: null, proposalId: "pr-1", notify: false }))
  })

  it("answers the refusal's status when the proposal no longer holds", async () => {
    m.apply.mockRejectedValue(new m.ApplyError(409, "Cette proposition ne peut plus être appliquée."))
    const res = await call()
    expect(res.status).toBe(409)
  })
})
