// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/env", () => ({ env: {}, releaseCheckEnabled: () => false }))

import { uniqueOrgSlug } from "@/lib/org-slug-server"

// A slug an organisation gave up stays reserved to it (settings route: « Ce slug est réservé. »).
// A new sign-up must not be handed it: the old public links and QR codes would reach a stranger.
const db = (live: string[], history: string[]) => ({
  organization: { findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => (live.includes(where.slug) ? { id: "o" } : null)) },
  orgSlugHistory: { findFirst: vi.fn(async ({ where }: { where: { slug: string } }) => (history.includes(where.slug) ? { id: "h" } : null)) },
})

describe("uniqueOrgSlug", () => {
  it("gives the plain slug when nothing holds it", async () => {
    expect(await uniqueOrgSlug("Les Amis", db([], []) as never)).toBe("les-amis")
  })

  it("skips a slug held by a live organisation", async () => {
    expect(await uniqueOrgSlug("Les Amis", db(["les-amis"], []) as never)).toBe("les-amis-1")
  })

  it("skips a slug another organisation used to have", async () => {
    expect(await uniqueOrgSlug("Les Amis", db([], ["les-amis"]) as never)).toBe("les-amis-1")
    expect(await uniqueOrgSlug("Les Amis", db(["les-amis-1"], ["les-amis"]) as never)).toBe("les-amis-2")
  })
})
