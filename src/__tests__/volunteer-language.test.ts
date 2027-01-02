// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { keepOfferedLanguages } from "@/i18n/offered-languages"

const m = vi.hoisted(() => ({ blocked: vi.fn(), miss: vi.fn(), allowed: vi.fn(), registration: vi.fn(), volunteer: vi.fn(), invite: vi.fn(), availability: vi.fn(), confirmation: vi.fn(), replacement: vi.fn(), updateMany: vi.fn(), report: vi.fn() }))
vi.mock("@/lib/token-rate-limit", () => ({ tokenLookupsBlocked: m.blocked, recordTokenMiss: m.miss, tokenUseAllowed: m.allowed }))
vi.mock("@/lib/report-error", () => ({ reportError: () => m.report }))
vi.mock("@/lib/prisma", () => ({ prisma: {
  registration: { findFirst: m.registration }, volunteer: { findFirst: m.volunteer, updateMany: m.updateMany }, memberInvite: { findFirst: m.invite },
  availabilityRequest: { findUnique: m.availability }, signupConfirmation: { findUnique: m.confirmation }, replacementCallLink: { findUnique: m.replacement },
} }))

import { PUT as putMine } from "@/app/api/public/mes-inscriptions/[token]/language/route"
import { PUT as putEvent } from "@/app/api/public/registrations/[token]/language/route"
import { linkLanguage } from "@/lib/link-language"

const open = { active: true, suspendedAt: null }
const person = (language: string | null, organizationId = "org-a") => ({ language, organizationId })
const client = { headers: new Headers() }

beforeEach(() => {
  vi.resetAllMocks()
  m.blocked.mockResolvedValue(false)
  m.allowed.mockResolvedValue(true)
  keepOfferedLanguages([{ id: "org-a", slug: "a", languages: ["en"] }])
})
afterEach(() => keepOfferedLanguages([]))

describe("the language behind a personal link (#1981)", () => {
  const of = (path: string, slug: string | null = "a") => linkLanguage(path, slug, client)

  it("is the person's, whatever the page or its API", async () => {
    const row = { volunteer: person("en"), event: { language: null } }
    for (const read of [m.registration, m.invite, m.availability, m.confirmation]) read.mockResolvedValue(row)
    m.volunteer.mockResolvedValue(person("en"))
    m.replacement.mockResolvedValue({ event: { language: null }, poolMember: { volunteer: person("en") } })
    for (const path of ["/my/t", "/api/public/registrations/t", "/api/public/registrations/t/roster", "/waitlist/t/confirm", "/mes-inscriptions/t", "/api/public/mes-inscriptions/t/absences", "/api/public/member-invite/t",
      "/disponibilites/t", "/api/public/availability/t", "/confirmation/t", "/api/public/confirmations/t/confirm", "/remplacement/t", "/ne-peux-pas/invitation/t/s", "/ne-peux-pas/inscription/t/s"]) expect(await of(path), path).toBe("en")
  })
  it("is the event's while the person's is unknown", async () => {
    m.registration.mockResolvedValue({ volunteer: person(null), event: { language: "en" } })
    expect(await of("/my/t")).toBe("en")
    m.registration.mockResolvedValue({ volunteer: person("fr"), event: { language: "en" } })
    expect(await of("/my/t")).toBe("fr")
  })
  it("reads nothing where there is no choice, or no link", async () => {
    for (const path of ["/fete", "/", "/api/public/registrations", "/api/public/registrations/link", "/my/a.b", "/constructor/t", "/ne-peux-pas/autre/t/s"]) expect(await of(path), path).toBeNull()
    expect(await of("/my/t", "b")).toBeNull()
    expect(await of("/my/t", null)).toBeNull()
    expect(m.registration).not.toHaveBeenCalled()
  })
  it("says nothing of another association's link, nor to a connection that tried too many", async () => {
    m.registration.mockResolvedValue({ volunteer: person("en", "org-b"), event: { language: "en" } })
    expect(await of("/my/t")).toBeNull()
    m.registration.mockClear()
    m.blocked.mockResolvedValue(true)
    expect(await of("/my/t")).toBeNull()
    expect(m.registration).not.toHaveBeenCalled()
  })
  it("never stops the page", async () => {
    m.registration.mockRejectedValue(new Error("down"))
    expect(await of("/my/t")).toBeNull()
    expect(m.report).toHaveBeenCalledOnce()
  })
})

describe.each([
  ["registrations", putEvent, () => m.registration.mockResolvedValue({ volunteerId: "v1", event: { organizationId: "org-a", organization: open } })],
  ["mes-inscriptions", putMine, () => m.volunteer.mockResolvedValue({ id: "v1", organizationId: "org-a", organization: open })],
] as const)("PUT /api/public/%s/[token]/language", (_, put, found) => {
  const send = (body: unknown) => put(new Request("http://localhost/x", { method: "PUT", body: JSON.stringify(body) }), { params: Promise.resolve({ token: "t" }) })

  it("keeps the language for the emails of the link's own person", async () => {
    found()
    expect((await send({ language: "en" })).status).toBe(200)
    expect(m.updateMany).toHaveBeenCalledExactlyOnceWith({ where: { id: "v1", organizationId: "org-a" }, data: { language: "en" } })
  })
  it("refuses an unknown link, counted, and a language that is not offered", async () => {
    expect((await send({ language: "en" })).status).toBe(404)
    expect(m.miss).toHaveBeenCalledOnce()
    found()
    for (const body of [{ language: "el" }, {}, null]) expect((await send(body)).status).toBe(400)
    keepOfferedLanguages([])
    expect((await send({ language: "en" })).status).toBe(400)
    expect((await send({ language: "fr" })).status).toBe(200)
    expect(m.updateMany).toHaveBeenCalledOnce()
  })
  it("answers too many attempts before looking the link up", async () => {
    found()
    m.blocked.mockResolvedValue(true)
    expect((await send({ language: "en" })).status).toBe(429)
    m.blocked.mockResolvedValue(false)
    m.allowed.mockResolvedValue(false)
    expect((await send({ language: "en" })).status).toBe(429)
    expect(m.updateMany).not.toHaveBeenCalled()
  })
})
