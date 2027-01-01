// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * @vitest-environment jsdom
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, render } from "@testing-library/react"
import { useTranslations } from "next-intl"
import { activityChanges, organiserViews } from "@/i18n/messages"

/** The pages of an activity (#2049) say its texts; an unknown link, or volunteering, the usual ones. */

vi.mock("next-intl/server", async () => (await import("@/i18n/testing")).frenchServer)
const blocked = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => false))
const recordTokenMiss = vi.hoisted(() => vi.fn())
vi.mock("@/lib/token-rate-limit", () => ({ tokenLookupsBlocked: blocked, recordTokenMiss }))
const requestHeaders = vi.hoisted(() => ({ value: new Headers() }))
vi.mock("next/headers", () => ({ headers: async () => requestHeaders.value }))
const db = vi.hoisted(() => ({
  registration: { findFirst: vi.fn() }, availabilityRequest: { findUnique: vi.fn() }, seriesHandover: { findUnique: vi.fn() }, event: { findFirst: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: db }))
vi.mock("@/lib/resolve-org", () => ({ resolveOrgSlug: async (slug: string) => (slug === "asso" ? { org: { id: "org-a" }, redirectUrl: null } : null) }))

import { hashToken } from "@/lib/token-hash"
import { kindOfPublicEvent } from "@/lib/event-kind-server"
import MyRegistrationsLayout from "@/app/my/[token]/layout"
import MyAvailabilityLayout from "@/app/disponibilites/[token]/layout"
import HandoverLayout from "@/app/passation/[token]/layout"

const link = "t".repeat(16)
const params = (token = link) => Promise.resolve({ token })

function Brief() { return <p>{useTranslations("missionBrief")("title")}</p> }
function Notice() { return <p>{useTranslations("availability")("correctionNotice", { team: "Les Amis" })}</p> }
function Anonymous() { return <p>{useTranslations("signupFields")("visibility.anonymous", { word: "benevole" })}</p> }

const PAGES = [
  ["/my", (token?: string) => MyRegistrationsLayout({ params: params(token), children: <Brief /> }), db.registration.findFirst, "editTokenHash", "personal", "Avant ton activité", "Avant ta mission"],
  ["/disponibilites", (token?: string) => MyAvailabilityLayout({ params: params(token), children: <Notice /> }), db.availabilityRequest.findUnique, "tokenHash", "availability", "tes créneaux", "tes missions"],
  ["/passation", (token?: string) => HandoverLayout({ params: params(token), children: <Anonymous /> }), db.seriesHandover.findUnique, "tokenHash", "handover", "Personne anonyme", "Bénévole anonyme"],
] as const

beforeEach(() => { vi.clearAllMocks(); blocked.mockResolvedValue(false); requestHeaders.value = new Headers({ "x-org-slug": "asso" }) })
afterEach(cleanup)

describe.each(PAGES)("%s/<token>", (_path, page, read, column, family, activity, usual) => {
  const shown = async (token?: string) => { cleanup(); return render(await page(token)).container.textContent }

  it("follows the kind of its event, read by the hash of its link and nothing more", async () => {
    read.mockResolvedValue({ event: { kind: "activite" } })
    expect(await shown()).toContain(activity)
    expect(read).toHaveBeenCalledExactlyOnceWith({ where: { [column]: hashToken(link) }, select: { event: { select: { kind: true } } } })
    read.mockResolvedValue({ event: { kind: "benevolat" } })
    expect(await shown()).toContain(usual)
  })
  it("keeps the usual texts for an unknown link, and leaves the miss to the page's API", async () => {
    read.mockResolvedValue(null)
    expect(await shown()).toContain(usual)
    expect(recordTokenMiss).not.toHaveBeenCalled()
  })
  it("reads nothing for a malformed link or a connection that tried too many", async () => {
    expect(await shown("<x>")).toContain(usual)
    blocked.mockResolvedValue(true)
    expect(await shown()).toContain(usual)
    expect(blocked).toHaveBeenLastCalledWith(expect.anything(), undefined, family)
    expect(read).not.toHaveBeenCalled()
  })
})

describe("the page after a sign-up", () => {
  it("reads the kind of the published event of its own organisation", async () => {
    db.event.findFirst.mockResolvedValue({ kind: "activite" })
    expect(await kindOfPublicEvent("yoga")).toBe("activite")
    expect(db.event.findFirst).toHaveBeenCalledWith({ where: { slug: "yoga", organizationId: "org-a", publicStatus: "published" }, select: { kind: true } })
  })
  it("reads no event without a known organisation", async () => {
    for (const h of [new Headers(), new Headers({ "x-org-slug": "autre" })]) {
      requestHeaders.value = h
      expect(await kindOfPublicEvent("yoga")).toBe("benevolat")
    }
    expect(db.event.findFirst).not.toHaveBeenCalled()
  })
})

describe("the texts a page sends to the browser", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : name.endsWith(".tsx") ? [path] : []
  })
  it("come from eventMessages() when an activity has its own", () => {
    // The organisers' screens get theirs from the address (src/i18n/request.ts).
    const zones = Object.keys(activityChanges).filter((view) => !(view in organiserViews))
    expect(zones).toContain("eventPage")
    const usual = files("src/app").flatMap((path) => [...readFileSync(path, "utf8").matchAll(/\{([^{}]+)\} = await getMessages\(\)/g)]
      .flatMap(([, names]) => names.split(",").map((n) => n.trim()).filter((n) => zones.includes(n)).map((n) => `${path}: ${n}`)))
    expect(usual).toEqual([])
  })
})
