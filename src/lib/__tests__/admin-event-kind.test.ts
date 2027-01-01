// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"

/** An organiser page gets the words of its event's kind (#2049) from its address alone. */

const findUnique = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({ prisma: { event: { findUnique } } }))
const requestHeaders = vi.hoisted(() => ({ value: new Headers() }))
vi.mock("next/headers", () => ({ headers: async () => requestHeaders.value, cookies: async () => ({ get: () => undefined }) }))
vi.mock("next-intl/server", () => ({ getRequestConfig: (config: unknown) => config }))

import { kindOfAdminPage } from "@/lib/admin-event-kind"
import { REQUEST_PATH_HEADER } from "@/lib/admin-next"
import requestConfig from "@/i18n/request"
import type { Messages } from "@/i18n/messages"

beforeEach(() => { findUnique.mockReset(); requestHeaders.value = new Headers() })

describe("the kind of the event an admin page is about", () => {
  it.each(["/admin/events/e1", "/admin/events/e1/shifts", "/admin/events/e1/availability/drafts?scope=all", "/admin/front-desk/events/e1"])("is read for %s, and nothing more", async (path) => {
    findUnique.mockResolvedValue({ kind: "activite" })
    expect(await kindOfAdminPage(path)).toBe("activite")
    expect(findUnique).toHaveBeenCalledExactlyOnceWith({ where: { id: "e1" }, select: { kind: true } })
  })
  it.each([null, "/admin/events", "/admin/events/new", "/admin/dashboard", "/admin/front-desk", "/admin/settings/activity"])("is the usual one, with no read, for %s", async (path) => {
    expect(await kindOfAdminPage(path)).toBe("benevolat")
    expect(findUnique).not.toHaveBeenCalled()
  })
  it("is the usual one for an unknown event, and when the read fails", async () => {
    findUnique.mockResolvedValueOnce(null)
    expect(await kindOfAdminPage("/admin/events/gone")).toBe("benevolat")
    findUnique.mockRejectedValueOnce(new Error("down"))
    expect(await kindOfAdminPage("/admin/events/e1")).toBe("benevolat")
  })
})

describe("the texts of a request", () => {
  const texts = async (path?: string) => {
    requestHeaders.value = new Headers(path ? { [REQUEST_PATH_HEADER]: path } : {})
    return (await (requestConfig as unknown as () => Promise<{ messages: Messages }>)()).messages.sectors.manage.postes
  }
  it("follow the event of the page", async () => {
    findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({ kind: where.id === "yoga" ? "activite" : "benevolat" }))
    expect(await texts("/admin/events/yoga/shifts")).toBe("Gérer les activités")
    expect(await texts("/admin/events/festival/shifts")).toBe("Gérer les postes")
    expect(await texts("/admin/dashboard")).toBe("Gérer les postes")
    expect(await texts()).toBe("Gérer les postes")
  })
})
