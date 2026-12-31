import { beforeEach, describe, expect, it, vi } from "vitest"
import { textsOf } from "@/i18n/testing"

const tVariables = textsOf("messageVariables")

/**
 * Message drafts written by an MCP assistant (#1742, lot 4): what the tool checks before storing a
 * draft, and the limits. The database is a small in-memory stand-in.
 */

type Draft = { id: string; organizationId: string; eventId: string; grantId: string | null; clientName: string; subject: string; message: string; audience: unknown; expiresAt: Date }
const state = vi.hoisted(() => ({
  drafts: [] as Draft[],
  events: new Map<string, { id: string; organizationId: string; personalDataAnonymizedAt: Date | null }>(),
  shifts: [] as { id: string; eventId: string; roleName: string }[],
  sectorOk: true,
  limitOk: true,
  locks: [] as string[],
  logs: [] as unknown[],
}))

vi.mock("@/lib/rate-limit", async (orig) => ({ ...(await orig<typeof import("@/lib/rate-limit")>()), rateLimit: vi.fn(async () => ({ ok: state.limitOk, retryAfter: state.limitOk ? 0 : 60 })) }))
vi.mock("@/lib/event-log", () => ({ logEvent: vi.fn(async (e: unknown) => { state.logs.push(e); return "log" }) }))
vi.mock("@/lib/targeted-message-build", () => ({ sectorAudienceAvailable: vi.fn(async () => state.sectorOk) }))
vi.mock("@/lib/prisma-org", () => ({
  getOrgClient: (organizationId: string) => ({
    event: { findFirst: async ({ where }: { where: { id: string } }) => { const e = state.events.get(where.id); return e && e.organizationId === organizationId ? e : null } },
    shift: {
      findFirst: async ({ where }: { where: { id?: string; eventId: string; roleName?: string } }) =>
        state.shifts.find((s) => s.eventId === where.eventId && state.events.get(s.eventId)?.organizationId === organizationId && (where.id === undefined || s.id === where.id) && (where.roleName === undefined || s.roleName === where.roleName)) ?? null,
    },
  }),
}))
vi.mock("@/lib/prisma", () => {
  const mcpMessageDraft = {
    count: async ({ where }: { where: { organizationId: string; expiresAt: { gt: Date } } }) => state.drafts.filter((d) => d.organizationId === where.organizationId && d.expiresAt > where.expiresAt.gt).length,
    create: async ({ data }: { data: Omit<Draft, "id"> }) => { const d = { ...data, id: `d${state.drafts.length + 1}` }; state.drafts.push(d); return { id: d.id } },
  }
  const tx = { mcpMessageDraft, $executeRaw: async (_s: TemplateStringsArray, key: string) => { state.locks.push(key); return 1 } }
  return { prisma: { mcpGrant: { findUnique: async () => ({ clientName: "Claude" }) }, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } }
})

const { createMcpDraft, draftInputProblems, MCP_DRAFT_TTL_DAYS } = await import("../mcp-message-drafts")
const { McpToolError } = await import("../mcp-organiser-tools")
const { sendProblems } = await import("../message-template")
const { MCP_LIMITS, MCP_DRAFT_ROUTE } = await import("../mcp-rate-limits")
const { FAIL_CLOSED_ROUTES } = await import("../rate-limit")

const AUTH = { grantId: "g1", organizationId: "org-a", adminUserId: "u1", clientId: "claude" }
const ok = { eventId: "ev-a", audience: { kind: "event" }, subject: "Merci", message: "Bonjour {prénom}, merci pour samedi." }
const NOW = new Date("2026-12-16T12:00:00Z")

beforeEach(() => {
  state.drafts = []
  state.events = new Map([["ev-a", { id: "ev-a", organizationId: "org-a", personalDataAnonymizedAt: null }], ["ev-b", { id: "ev-b", organizationId: "org-b", personalDataAnonymizedAt: null }]])
  state.shifts = [{ id: "sh-a", eventId: "ev-a", roleName: "Bar" }, { id: "sh-b", eventId: "ev-b", roleName: "Bar" }]
  state.sectorOk = true
  state.limitOk = true
  state.locks = []
  state.logs = []
})

describe("draft input", () => {
  it("keeps a valid draft, trimmed", () => {
    expect(draftInputProblems({ audience: { kind: "shift", shiftId: "sh-a" }, subject: "  Rappel ", message: " Texte " })).toEqual({ audience: { kind: "shift", shiftId: "sh-a" }, subject: "Rappel", message: "Texte" })
  })
  it("refuses an unknown audience, an empty or long subject or message, a subject on two lines", () => {
    for (const bad of [
      { ...ok, audience: { kind: "everyone" } },
      { ...ok, audience: { kind: "shift" } },
      { ...ok, subject: " " },
      { ...ok, subject: "x".repeat(121) },
      { ...ok, subject: "Objet\r\nBcc: x@example.org" },
      { ...ok, subject: "Objet\u0007" },
      { ...ok, message: "" },
      { ...ok, message: "x".repeat(2001) },
    ]) expect(typeof draftInputProblems(bad), JSON.stringify(bad).slice(0, 60)).toBe("string")
  })
  it("refuses template variables the send would refuse", () => {
    expect(draftInputProblems({ ...ok, message: "Bonjour {inconnue}" })).toMatch(/Variable inconnue/)
    // Same rule as the send (sendProblems): a variable out of place for the audience is refused too.
    for (const message of ["{poste}", "{créneau}", "{événement}", "{prénom}"]) {
      const sendRefuses = sendProblems(tVariables, message, "invited_without_shift").length > 0
      expect(typeof draftInputProblems({ ...ok, audience: { kind: "invited_without_shift" }, message }) === "string", message).toBe(sendRefuses)
    }
  })
})

describe("createMcpDraft", () => {
  it("stores the audience selector, never a list of people, with the assistant's name, and logs it", async () => {
    const r = await createMcpDraft(AUTH, { ...ok, audience: { kind: "role", roleName: "Bar" } }, NOW)
    expect(r.expiresAt.getTime() - NOW.getTime()).toBe(MCP_DRAFT_TTL_DAYS * 24 * 3600 * 1000)
    expect(state.drafts).toEqual([expect.objectContaining({ organizationId: "org-a", eventId: "ev-a", grantId: "g1", clientName: "Claude", audience: { kind: "role", roleName: "Bar" } })])
    expect(state.logs).toEqual([expect.objectContaining({ eventId: "ev-a", action: "message.draft_prepared", actor: { type: "admin", id: "u1" }, entityId: r.draftId })])
    expect(state.locks).toEqual(["mcp_draft:org-a"])
  })
  it("refuses an event, shift or role of another organisation, an unknown sector, an anonymised event", async () => {
    await expect(createMcpDraft(AUTH, { ...ok, eventId: "ev-b" }, NOW)).rejects.toThrow(McpToolError)
    await expect(createMcpDraft(AUTH, { ...ok, audience: { kind: "shift", shiftId: "sh-b" } }, NOW)).rejects.toThrow(/Créneau introuvable/)
    await expect(createMcpDraft(AUTH, { ...ok, audience: { kind: "role", roleName: "Cuisine" } }, NOW)).rejects.toThrow(/poste/)
    state.sectorOk = false
    await expect(createMcpDraft(AUTH, { ...ok, audience: { kind: "sector", sectorId: "s1" } }, NOW)).rejects.toThrow(/Secteur introuvable/)
    state.events.get("ev-a")!.personalDataAnonymizedAt = NOW
    await expect(createMcpDraft(AUTH, ok, NOW)).rejects.toThrow(/anonymisé/)
    expect(state.drafts).toEqual([])
  })
  it("refuses past the hourly limit of the grant, a limit that fails closed", async () => {
    expect(FAIL_CLOSED_ROUTES.has(MCP_DRAFT_ROUTE)).toBe(true)
    state.limitOk = false
    await expect(createMcpDraft(AUTH, ok, NOW)).rejects.toThrow(/par heure/)
    expect(state.drafts).toEqual([])
  })
  it("refuses once the organisation has the most drafts waiting; expired ones and other organisations do not count", async () => {
    for (let i = 0; i < MCP_LIMITS.draftsPendingPerOrganisation - 1; i++) await createMcpDraft(AUTH, ok, NOW)
    state.drafts.push({ ...state.drafts[0], id: "old", expiresAt: new Date(NOW.getTime() - 1) }, { ...state.drafts[0], id: "other", organizationId: "org-b" })
    await createMcpDraft(AUTH, ok, NOW)
    await expect(createMcpDraft(AUTH, ok, NOW)).rejects.toThrow(/attendent une relecture/)
  })
})
