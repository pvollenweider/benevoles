/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render } from "@testing-library/react"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}))

import EventPageClient, { type EventData } from "@/app/[eventSlug]/EventPageClient"
import type { GroupFilter } from "@/lib/group-links"
import { textsOutsideCatalogue } from "../outside-catalogue"
import type { AppLocale } from "../locales"
import { textsIn } from "../testing"

// The event page (#648), in the pseudo-language: its header, the messages around the schedule, the
// switches and what they announce, then the sign-up form and its recap.

const TOKEN = "a".repeat(32)
const shift = (id: string, over: object = {}) => ({
  id, roleName: "Bar", label: "Bar", description: null, date: "2030-06-01T00:00:00.000Z", startTime: "10:00", endTime: "12:00",
  capacity: 2, registered: 0, spotsLeft: 2, status: "open", locationDetails: null, displayOrder: 0, waitlistEnabled: false, minAge: null, colorKey: null, ...over,
})
const base = {
  id: "e", slug: "fete", title: "Fête", organizationName: "Asso", description: null, location: null, latitude: 46, longitude: 6,
  startDate: "2030-06-01T00:00:00.000Z", endDate: "2030-06-01T00:00:00.000Z", publicInstructions: null, confirmationMessage: null,
  requirePhone: false, registrationsOpen: true, registrationOpensAt: null, registrationClosesAt: "2030-05-30T10:00:00Z", timeZone: "Europe/Zurich",
  accentColorKey: null, showSchedule: [], volunteerCharter: null, hasOrgInsurance: true, pages: [{ slug: "plan", title: "Plan" }], questions: [],
  shiftRosterEnabled: true, rollingWindow: { weeks: 6, hiddenFrom: "2030-06-05" },
  shifts: [shift("s1", { maxPerVolunteer: 2 }), shift("s2", { roleName: "Cuisine", label: "Cuisine", startTime: "11:00", endTime: "13:00" }), shift("s3", { maxPerVolunteer: 2, startTime: "14:00", endTime: "15:00" }), shift("s4", { maxPerVolunteer: 2, startTime: "16:00", endTime: "17:00" })],
} satisfies EventData
const long = {
  startDate: "2030-06-01T00:00:00.000Z", endDate: "2030-07-31T00:00:00.000Z",
  shifts: ["2030-06-02", "2030-06-09", "2030-06-16", "2030-06-23", "2030-07-07", "2030-07-14", "2030-07-21", "2030-07-28"].map((day) => shift(day, { date: `${day}T00:00:00.000Z` })),
}
const ended = { shifts: [shift("s1", { status: "ended" })] }
const group: { groupFilter: GroupFilter } = { groupFilter: { kind: "filtered", code: "abcd2345", name: "Amicale", roleNames: ["Bar"], hideFull: false } }

/** What people wrote, and the sentences of shared parts that come with « Mes inscriptions » or with the sign-up form. */
const known = ["Léa\u00a0D.", "Léa D.", "Fête", "Asso", "Plan", "Bar", "Cuisine", "Amicale", "Léa", "Dor", "Aline M.", "benevol.app v"]
const later = [
  "Aller au contenu", "Si une inscription existe à cette adresse", "Adresse email", "Recevoir mon lien", "Email",
  "La page ne s'est pas chargée", "Recharger la page",
]
const dates = /\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|juin|juillet|mai|de|à|h|et)\b|1er|\d+h?\d*/giu
const outside = () => textsOutsideCatalogue(known).filter((text) => !later.some((part) => text.includes(part)) && /\p{L}/u.test(known.reduce((rest, k) => rest.replaceAll(k, ""), text).replace(/^[\w-]+: /, "").replace(/\[[^\]]*\]/g, "").replace(dates, "")))

const settle = async () => { for (let i = 0; i < 3; i++) await act(async () => { await new Promise((done) => setTimeout(done, 20)) }) }
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body })

async function open(props: Partial<Parameters<typeof EventPageClient>[0]> & { event?: object | null } = {}, { url = "/fete", session = false, locale = "fr-x-pseudo", roster = () => json({ available: false }) }: { url?: string; session?: boolean; locale?: string; roster?: () => unknown } = {}) {
  window.history.replaceState(null, "", url)
  if (session) localStorage.setItem("benevoles_token_fete", TOKEN)
  vi.stubGlobal("fetch", vi.fn(async (address: string) => {
    if (address.includes("/roster")) return roster()
    if (address.includes("/registrations/")) return json({ volunteer: { firstName: "Léa", lastName: "Dor", email: "lea@example.org" }, registrations: [{ id: "r", token: TOKEN, shiftId: "s1", status: "active", cancellable: true, shift: { id: "s1" } }] })
    return json({ error: "unknown" }, 404)
  }))
  const { event = {}, ...rest } = props
  const { container } = render(<EventPageClient orgSlug="asso" eventSlug="fete" {...(event ? { initialEvent: { ...base, ...event } } : {})} {...rest} />, { wrapper: textsIn(locale as AppLocale) })
  await settle()
  return async (selector: string) => {
    const target = container.querySelector(selector)
    expect(target, selector).not.toBeNull()
    fireEvent.click(target!)
    await settle()
  }
}

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); vi.unstubAllGlobals() })

describe("the event page around its schedule, outside the catalogue", () => {
  it.each([
    ["open", {}, "/fete"], ["closed", { event: { registrationsOpen: false } }, "/fete"], ["not open yet", { event: { registrationOpensAt: "2030-05-01T10:00:00Z" } }, "/fete"],
    ["registrations over", { event: { registrationClosesAt: "2020-05-01T10:00:00Z" } }, "/fete"], ["reserved roles", { event: { reservedRoles: ["Bar"] } }, "/fete"],
    ["everything ended", { event: ended }, "/fete"], ["everything ended for a group", { event: ended, ...group }, "/fete"], ["no date left", { event: { shifts: [] } }, "/fete"],
    ["unknown group", { groupFilter: { kind: "unknown" } as const }, "/fete"], ["group without a role left", { groupFilter: { kind: "empty", code: "abcd2345", name: "Amicale" } as const }, "/fete"],
    ["shared shift", { shiftShare: { kind: "bookable", code: "abcd2345", shiftId: "s1" } as const }, "/fete"], ["shared shift gone", { shiftShare: { kind: "unavailable" } as const }, "/fete"],
    ["embedded", { embed: true }, "/fete"], ["proposed shift", {}, "/fete?creneau=s1"], ["proposed shift gone", {}, "/fete?creneau=gone"],
    ["still loading or unknown", { event: null }, "/fete"],
  ])("%s: nothing", async (_, props, url) => {
    await open(props, { url })
    expect(document.body.textContent).toContain("[")
    expect(outside()).toEqual([])
  })

  it("choosing shifts, up to the limit: nothing", async () => {
    const click = await open()
    for (const id of ["s1", "s3", "s4"]) {
      await click(`[data-shift-id="${id}"]`)
      expect(outside(), id).toEqual([])
    }
    expect(document.querySelectorAll("[data-continue]").length).toBeGreaterThan(0)
  })

  it("two shifts at the same time, when the event allows it: nothing", async () => {
    const click = await open({ event: { overlapsAllowed: true } })
    await click('[data-shift-id="s1"]')
    await click('[data-shift-id="s2"]')
    expect(outside()).toEqual([])
  })

  it("the group link's button: nothing", async () => {
    await open(group)
    const button = [...document.querySelectorAll("main button")].find((b) => b.previousElementSibling?.textContent?.includes("Amicale"))!
    for (let i = 0; i < 2; i++) {
      fireEvent.click(button)
      await settle()
      expect(outside()).toEqual([])
    }
  })

  it("another month: nothing", async () => {
    await open({ event: long })
    const july = [...document.querySelectorAll("button")].find((b) => /juillet/i.test(b.textContent ?? ""))!
    fireEvent.click(july)
    await settle()
    expect([...document.querySelectorAll('[aria-live="polite"]')].some((region) => /juillet/i.test(region.textContent ?? ""))).toBe(true)
    expect(outside()).toEqual([])
  })

  it.each([
    ["shown", () => json({ available: true, shifts: [{ shiftId: "s2", names: ["Aline M."], othersCount: 1, own: false }] })],
    ["refused", () => json({ available: false })],
    ["failed", () => json({}, 500)],
  ])("« Voir qui est inscrit » %s: nothing", async (_, roster) => {
    const click = await open({}, { session: true, roster })
    await click('[role="switch"]')
    expect(outside()).toEqual([])
  })
})

describe("the sign-up form, outside the catalogue", () => {
  const question = (id: string, type: string, over: object = {}) => ({ id, label: "Permis", type, options: ["Voiture", "Vélo"], required: false, minValue: null, maxValue: null, parentId: null, showIfValues: [], roleNames: [], ...over })
  const questions = [question("t", "text"), question("n0", "number"), question("n1", "number", { minValue: 1, maxValue: 9 }), question("n2", "number", { maxValue: 9 }), question("y", "yesno"), question("m", "multiple"), question("mr", "multiple", { required: true })]
  const overlapping = [shift("s1"), shift("s2", { roleName: "Cuisine", label: "Cuisine", startTime: "11:00", endTime: "13:00" })]
  const states = [
    shift("s1", { status: "full", waitlistEnabled: true, minAge: 16 }), shift("s2", { requiresApproval: true, startTime: "12:00", endTime: "13:00" }),
    shift("s3", { startTime: "14:00", endTime: "15:00", reservedAnswer: { questionId: "x", questionLabel: "Permis", answers: ["Voiture", "Vélo"] } }),
  ]
  /** What people wrote; « (jusqu'au lendemain) » and the dates come with the languages of the hours. */
  const typed = ["Permis", "Voiture", "Vélo"]

  const form = async (event: object, session = false, locale?: string) => {
    const click = await open({ event }, { session, locale })
    for (const id of ["s1", "s2", "s3"]) if (!(session && id === "s1") && document.querySelector(`[data-shift-id="${id}"]`)) await click(`[data-shift-id="${id}"]`)
    await click("[data-continue]")
    expect(document.querySelector("form #reg-firstname")).not.toBeNull()
    return click
  }
  const left = () => outside().filter((text) => /\p{L}/u.test([...typed, ...known].reduce((rest, k) => rest.replaceAll(k, ""), text).replace(/^[\w-]+: /, "").replace(/\[[^\]]*\]/g, "").replace(dates, "")))

  it.each([
    ["simple", { shiftRosterEnabled: false }], ["with a phone and the roster", { requirePhone: true }], ["for members", { registrantWord: "membre" }],
    ["with questions", { questions }], ["waitlist, request, minimum age, required answer", { shifts: states }],
    ["overlaps allowed", { overlapsAllowed: true, shifts: overlapping }], ["several overlaps allowed", { overlapsAllowed: true, shifts: [...overlapping, shift("s3", { startTime: "11:30", endTime: "12:30" })] }],
    ["roles that may overlap", { shifts: overlapping.map((s) => ({ ...s, overlapAllowed: true })) }], ["no convention", { volunteerConventionEnabled: false }],
  ])("%s: nothing", async (_, event) => {
    await form(event)
    expect(left()).toEqual([])
  })

  it.each([["without questions", {}], ["with questions", { questions }]])("from the volunteer's session, %s: nothing", async (_, event) => {
    await form(event, true)
    expect(left()).toEqual([])
  })

  it("contact details kept on the device, then erased: nothing", async () => {
    localStorage.setItem("benevoles_contact", JSON.stringify({ firstName: "Léa", lastName: "Dor", email: "lea@example.org", phone: "" }))
    await form({})
    expect(left()).toEqual([])
    const forget = [...document.querySelectorAll("form button")].find((b) => b.previousElementSibling?.tagName === "P")!
    fireEvent.click(forget)
    await settle()
    expect(document.getElementById("action-notice")).not.toHaveProperty("textContent", "")
    expect(left()).toEqual([])
  })

  it("a minor, by the birth date: nothing", async () => {
    await form({ shifts: states })
    fireEvent.change(document.getElementById("reg-birthdate")!, { target: { value: "2020-01-01" } })
    await settle()
    expect(left()).toEqual([])
  })

  it("each error of the form, then a cut connection: nothing", async () => {
    await form({ requirePhone: true, questions: [question("n1", "number", { minValue: 1, maxValue: 9 })], shifts: [shift("s1", { minAge: 16 })] })
    const element = document.querySelector("form")!
    const field = (id: string) => document.getElementById(id) as HTMLInputElement
    const fill = (id: string, value: string) => fireEvent.change(field(id), { target: { value } })
    const refusals = new Set<string>()
    const send = async () => {
      fireEvent.submit(element)
      await settle()
      refusals.add(document.getElementById("signup-error")?.textContent ?? document.getElementById("signup-failure")?.textContent ?? "")
      expect(left()).toEqual([])
    }
    fireEvent.invalid(field("reg-firstname"))
    await settle()
    expect(document.getElementById("reg-firstname-error")).not.toBeNull()
    expect(left()).toEqual([])
    await send()
    fireEvent.click(field("reg-charter"))
    await send()
    fireEvent.click(field("reg-consent"))
    await send()
    fill("reg-firstname", "Léa"); fill("reg-lastname", "Dor"); fill("reg-email", "lea@example.org")
    await send()
    fill("reg-phone", "1".repeat(60))
    await send()
    fill("reg-phone", "079")
    await send()
    fill("reg-birthdate", "2020-01-01")
    await send()
    fill("reg-birthdate", "1990-01-01"); fill("q-n1", "50")
    await send()
    fill("q-n1", "5")
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("cut") }))
    await send()
    expect(document.getElementById("signup-failure")).not.toBeNull()
    expect(refusals.size).toBe(9)
    expect([...refusals]).not.toContain("")
  })

  describe("a refusal of the server", () => {
    const refused = async (body: object, status = 409, locale?: string) => {
      await form({ questions: [question("q1", "text")] }, false, locale)
      const type = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } })
      type("reg-firstname", "Léa"); type("reg-lastname", "Dor"); type("reg-email", "lea@example.org")
      fireEvent.click(document.getElementById("reg-charter")!)
      fireEvent.click(document.getElementById("reg-consent")!)
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status, json: async () => body })))
      fireEvent.submit(document.querySelector("form")!)
      await settle()
      return document.getElementById("signup-failure")!
    }

    it.each([
      ["a full shift", { code: "shiftFull", shift: "Permis" }], ["registrations closed", { code: "window", reason: "closed", opensAt: null, timeZone: "Europe/Zurich" }],
      ["a duplicate", { code: "duplicate" }],
    ])("%s, by its code: nothing", async (_, refusal) => {
      const alert = await refused({ error: "Une phrase en français.", refusal })
      expect(alert.textContent).not.toContain("Une phrase en français.")
      expect(alert.querySelector("[lang]")).toBeNull()
      expect(left()).toEqual([])
    })

    it("refused answers are said on their own field too", async () => {
      await refused({ error: "En français.", questionErrors: [{ questionId: "q1", message: "En français." }], refusal: { code: "answers", answers: [{ question: "Permis", problem: { code: "required" } }] } }, 400)
      expect(document.getElementById("q-q1-error")!.textContent).toMatch(/^\[/)
      expect(left()).toEqual([])
    })

    it("an unknown code, on a page in another language: the server's sentence, already in that language", async () => {
      const alert = await refused({ error: "Une phrase en français.", refusal: { code: "later" } }, 409, "el")
      expect(alert.textContent).toContain("Une phrase en français.")
      expect(alert.querySelector("[lang]")).toBeNull()
    })
  })

  it("the convention's dialog, apart from its text: nothing", async () => {
    const click = await form({ volunteerCharter: "Permis" })
    await click("#reg-charter-text button")
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    expect(left()).toEqual([])
  })
})
