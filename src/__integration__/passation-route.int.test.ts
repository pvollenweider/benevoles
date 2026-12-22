// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest"

/**
 * The public route of a handover link (#1923, lot 5d-3b) against a real Postgres: opening the link
 * writes nothing, the preview and the acceptance go through POST, the answer never carries a
 * personal token, an unknown link or another organisation's site answers the same 404, a bad body
 * is refused, nothing is cached.
 */

const site = vi.hoisted(() => ({ slug: null as string | null }))
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
vi.mock("next/headers", () => ({ headers: async () => new Headers(site.slug ? { "x-org-slug": site.slug } : {}) }))

import { prisma } from "@/lib/prisma"
import { GET, POST } from "@/app/api/public/passation/[token]/route"
import { proposeHandover } from "@/lib/series-handover-server"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-passation-${Date.now()}`
const TZ = "Europe/Zurich"
// Dates ahead of the real clock: the route uses the current time.
const year = new Date().getUTCFullYear() + 2
const DAYS = [`${year}-03-04`, `${year}-03-11`]

describe.skipIf(!url)("the public route of a handover link (#1923)", () => {
  let orgId = ""
  let otherSlug = ""
  let n = 0
  // A fresh client address per request: the failed-lookup budget is per IP.
  const call = (method: "GET" | "POST", token: string, body?: unknown) => {
    const req = new Request(`http://localhost/api/public/passation/${token}`, {
      method, headers: { "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${++n % 250}` },
      ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
    })
    const ctx = { params: Promise.resolve({ token }) }
    return method === "GET" ? GET(req, ctx) : POST(req, ctx)
  }

  beforeAll(async () => {
    const org = (slug: string) => prisma.organization.create({ data: { name: `Asso ${slug}`, slug, timeZone: TZ, publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date(), volunteerConventionEnabled: false } })
    orgId = (await org(tag)).id
    otherSlug = (await org(`${tag}-other`)).slug
  })
  afterAll(async () => {
    for (const slug of [tag, `${tag}-other`]) {
      const o = await prisma.organization.findUnique({ where: { slug }, select: { id: true } })
      if (!o) continue
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: o.id } })
      await prisma.orgLog.deleteMany({ where: { organizationId: o.id } })
      await prisma.event.deleteMany({ where: { organizationId: o.id } })
      await prisma.volunteer.deleteMany({ where: { organizationId: o.id } })
      await prisma.organization.delete({ where: { id: o.id } })
    }
    await prisma.$disconnect()
  })

  async function proposal() {
    const event = await prisma.event.create({ data: { organizationId: orgId, slug: `${tag}-e${++n}`, title: "Bar du vendredi", publicStatus: "published", startDate: new Date(`${year}-01-01`), endDate: new Date(`${year}-12-31`) } })
    const rule = await prisma.shiftRecurrence.create({ data: { eventId: event.id, roleName: "Bar", label: "Bar", weekdays: [2], startTime: "18:00", endTime: "22:00", slotMinutes: 240, capacity: 1, fromDate: new Date(`${year}-01-01`), untilDate: new Date(`${year}-12-31`) } })
    const holder = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Thomas", lastName: `Weber ${n}`, email: `${tag}-h${n}@example.org` } })
    const series = await prisma.registrationSeries.create({ data: { eventId: event.id, recurrenceId: rule.id, volunteerId: holder.id, startTime: "18:00", fromDay: new Date(DAYS[0]) } })
    for (const day of DAYS) {
      const shift = await prisma.shift.create({ data: { eventId: event.id, recurrenceId: rule.id, roleName: "Bar", label: "Bar", date: new Date(day), startTime: "18:00", endTime: "22:00", capacity: 1 } })
      await prisma.registration.create({ data: { eventId: event.id, shiftId: shift.id, volunteerId: holder.id, status: "active", seriesId: series.id, source: "public_form", ...registrationToken.data(generateToken()) } })
    }
    const sofia = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Sofia", lastName: `Rossi ${n}`, email: `${tag}-s${n}@example.org` } })
    const out = await proposeHandover({ volunteerId: holder.id, eventId: event.id, seriesId: series.id, email: sofia.email!, now: new Date() })
    if (out.kind !== "proposed") throw new Error(out.kind)
    return { token: out.token, id: out.id, sofia, series }
  }

  it("shows the offer without writing anything, then previews and accepts by POST, never answering a personal token", async () => {
    const p = await proposal()
    const opened = await call("GET", p.token)
    expect(opened.status).toBe(200)
    expect(opened.headers.get("Cache-Control")).toBe("private, no-store")
    expect(await opened.json()).toMatchObject({ kind: "offer", roleName: "Bar", days: { transfer: DAYS } })
    expect((await prisma.seriesHandover.findUniqueOrThrow({ where: { id: p.id } })).status).toBe("open")

    const preview = await (await call("POST", p.token, { action: "preview" })).json()
    expect(preview).toMatchObject({ kind: "preview", days: { transfer: DAYS } })
    const accepted = await call("POST", p.token, { action: "accept", termsHash: preview.termsHash })
    const body = await accepted.json()
    expect(body).toMatchObject({ kind: "applied" })
    expect(JSON.stringify(body)).not.toMatch(/personalToken|editToken/)
    expect(await prisma.registration.count({ where: { volunteerId: p.sofia.id, status: "active" } })).toBe(2)
    expect(await (await call("GET", p.token)).json()).toEqual({ kind: "applied" })
  })

  it("refuses by POST, and the same link then reads as over", async () => {
    const p = await proposal()
    expect(await (await call("POST", p.token, { action: "refuse" })).json()).toEqual({ kind: "refused_by_you" })
    expect(await (await call("GET", p.token)).json()).toEqual({ kind: "gone" })
    expect(await (await call("POST", p.token, { action: "refuse" })).json()).toEqual({ kind: "gone" })
  })

  it("answers the same 404 for an unknown link and on another organisation's site, and refuses a bad body", async () => {
    const p = await proposal()
    const unknown = await call("GET", generateToken())
    expect(unknown.status).toBe(404)
    expect(await unknown.json()).toEqual({ kind: "gone" })
    site.slug = otherSlug
    try {
      const foreign = await call("GET", p.token)
      expect(foreign.status).toBe(404)
      expect(await foreign.json()).toEqual({ kind: "gone" })
    } finally {
      site.slug = null
    }
    expect((await call("POST", p.token, "pas du json")).status).toBe(400)
    expect((await call("POST", p.token, { action: "accept" })).status).toBe(400)
    expect((await call("POST", p.token, { action: "preview", profile: { firstName: "Léa", isAdmin: true } })).status).toBe(400)
    expect((await prisma.seriesHandover.findUniqueOrThrow({ where: { id: p.id } })).status).toBe("open")
  })
})
