/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, render, screen } from "@/i18n/testing-render"

// Paramètres › Assistants IA (#1742): a super admin acting in an organisation is told why there is
// nothing to set, instead of being sent back to Paramètres without a word.
const getOrgContext = vi.hoisted(() => vi.fn())
const globallyEnabled = vi.hoisted(() => vi.fn(async () => true))
const orgFind = vi.hoisted(() => vi.fn(async () => ({ mcpEnabled: false, mcpPersonalDataAllowed: false, timeZone: null })))
vi.mock("next-intl/server", async () => (await import("@/i18n/testing")).frenchServer)
vi.mock("@/i18n/ViewTexts", () => ({ default: ({ children }: { children: React.ReactNode }) => children }))
vi.mock("@/lib/auth-guard", () => ({ getOrgContext }))
vi.mock("next/navigation", () => ({ redirect: vi.fn((url: string) => { throw new Error(`NEXT_REDIRECT:${url}`) }), useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/lib/mcp-oauth-store", () => ({ listMcpGrants: vi.fn(async () => []), mcpGloballyEnabled: globallyEnabled }))
vi.mock("@/lib/beta-access", () => ({ canAdoptBeta: vi.fn(async () => true), readOpenBetaCapabilities: vi.fn(async () => ["aiAssistants"]) }))
vi.mock("@/lib/prisma", () => ({ prisma: { organization: { findUnique: orgFind }, mcpGrant: { findMany: vi.fn(async () => []) } } }))

import AssistantsSettingsPage from "@/app/admin/settings/assistants/page"

const as = (role: string) => getOrgContext.mockResolvedValue({ organizationId: "org-a", session: { user: { id: "u-1", role } } })

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

describe("Paramètres › Assistants IA", () => {
  it("tells a super admin that assistants are set with an organisation account, and reads nothing", async () => {
    as("super_admin")
    render(await AssistantsSettingsPage())
    expect(screen.getByRole("heading", { level: 1, name: "Assistants IA" })).toBeInTheDocument()
    expect(screen.getByText(/se règlent avec un compte de l.organisation/)).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(orgFind).not.toHaveBeenCalled()
  })

  it("shows the owner's switch to an owner", async () => {
    as("admin")
    render(await AssistantsSettingsPage())
    expect(screen.getByRole("button", { name: "Activer les assistants IA" })).toBeInTheDocument()
  })
})
