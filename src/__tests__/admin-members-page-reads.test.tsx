// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"
import type { ReactElement, ReactNode } from "react"

// The members page (#1862): its independent reads start together, and the filter's tags come from
// the members already loaded, not from a second read of every member.
const m = vi.hoisted(() => ({ started: [] as string[], release: [] as (() => void)[], volunteerFindMany: vi.fn() }))
const deferred = <T,>(name: string, value: T) => () => {
  m.started.push(name)
  return new Promise<T>((resolve) => m.release.push(() => resolve(value)))
}
vi.mock("@/lib/auth-guard", () => ({ getOrgContext: async () => ({ organizationId: "org-a", session: {}, db: {
  volunteer: { findMany: m.volunteerFindMany },
  organization: { findUnique: async () => ({ timeZone: "Europe/Zurich" }) },
  event: { findMany: vi.fn(deferred("inviteTargets", [])) },
} }) }))
vi.mock("@/lib/env", () => ({ env: { AUTH_SECRET: "a".repeat(32) } }))
vi.mock("@/lib/member-duplicates-data", () => ({ countDuplicatePairs: vi.fn(async () => 0) }))
vi.mock("@/lib/delivery-outcomes-data", () => ({ loadAddressStatuses: vi.fn(deferred("addressStatuses", new Map())) }))
const noHours = { plannedMinutes: 0, attestedMinutes: 0, endedEarlyCount: 0, lastShiftDate: null, lastPresenceDate: null }
vi.mock("@/lib/member-list-hours-data", () => ({ loadMemberListHours: vi.fn(deferred("hours", new Map([["v1", noHours], ["v2", noHours]]))) }))
vi.mock("@/lib/member-deletion-data", () => ({ loadMemberDeletionFacts: vi.fn(deferred("deletionFacts", new Map())) }))
vi.mock("@/components/admin/MembersManager", () => ({ default: function MembersManager() { return null } }))
vi.mock("@/components/admin/HelpLink", () => ({ default: () => null }))
vi.mock("@/components/admin/InviteToEventMenu", () => ({ default: () => null }))

function find(node: ReactNode, name: string): ReactElement<Record<string, unknown>> | null {
  if (!node || typeof node !== "object") return null
  if (Array.isArray(node)) {
    for (const child of node) { const hit = find(child, name); if (hit) return hit }
    return null
  }
  const el = node as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === "function" && el.type.name === name) return el as ReactElement<Record<string, unknown>>
  return find(el.props?.children, name)
}

const member = (id: string, tags: string[]) => ({
  id, firstName: "Léa", lastName: "Rochat", email: null, phone: null, tags, active: true, notes: null, birthDate: null,
  availabilityPeriods: [], availabilityNote: null, mergedIntoId: null, mergedAt: null, erasedAt: null, createdAt: new Date("2026-01-01"), updatedAt: new Date("2026-01-01"),
})

describe("members page reads (#1862)", () => {
  it("starts its independent reads together and reads the members once", async () => {
    m.volunteerFindMany.mockResolvedValue([member("v1", ["Sécurité", "buvette"]), member("v2", ["Électricien", "buvette"])])
    const { default: Page } = await import("@/app/admin/members/page")
    const page = Page({ searchParams: Promise.resolve({}) })
    // All four reads have started before any of them answers.
    await vi.waitFor(() => expect(m.started.sort()).toEqual(["addressStatuses", "deletionFacts", "hours", "inviteTargets"]))
    for (const release of m.release) release()
    const el = find(await page, "MembersManager")
    expect(m.volunteerFindMany).toHaveBeenCalledOnce()
    expect(el?.props.allTags).toEqual(["buvette", "Électricien", "Sécurité"])
  })
})
