// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, expect, it, vi } from "vitest"
import { fmtRange } from "@/lib/gantt-utils"
import { recipientLanguage, signupLanguage } from "@/lib/recipient-language"
import { saySpokenFields, spoken } from "@/lib/notifications/spoken-fields"
import { render } from "@/lib/notifications/templates"
import { notFoundTitle } from "@/lib/not-found-links"
import { orgHomeTitle, orgHomeWords } from "@/lib/share-sentences"
import { buildVolunteerCharter, DEFAULT_VOLUNTEER_CHARTER, isCustomizedCharter, resolveCharterText } from "@/lib/volunteer-charter"
import { libraryTemplates } from "@/lib/message-template-library"
import { dateText } from "@/lib/dates"
import { frenchTexts, serverTexts } from "../answers"
import { textsOf } from "../testing"
import { clockText, shortDuration } from "../clock"
import { colon, currentLocale, insideSentence, readerTexts, semicolon } from "../current"
import { inLanguage } from "../language-scope"
import { keepOfferedLanguages } from "../offered-languages"
import { organiserLanguage, pageLanguages } from "../page-languages"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))

const english = <T>(write: () => T) => inLanguage("en", write)
const day = new Date("2031-07-04T00:00:00Z")

afterEach(() => keepOfferedLanguages([]))

describe("the language to write in", () => {
  it("is French outside of a request, and the one asked for inside", async () => {
    expect(currentLocale()).toBe("fr")
    expect(english(currentLocale)).toBe("en")
    expect(await english(async () => { await Promise.resolve(); return currentLocale() })).toBe("en")
    expect(currentLocale()).toBe("fr")
  })

  it("gives hours, lengths and punctuation their form", () => {
    expect([clockText(9, 0), clockText(9, 30), clockText(9, 0, { pad: true }), clockText(9, 30, { spaced: true })]).toEqual(["9h", "9h30", "09h", "9 h 30"])
    expect(english(() => [clockText(9, 0), clockText(9, 30, { spaced: true }), clockText(25, 30)])).toEqual(["09:00", "09:30", "01:30"])
    expect([clockText(24, 0), clockText(24, 0, { bound: true })]).toEqual(["0h", "24h"])
    expect([shortDuration(3, 30), english(() => shortDuration(3, 30))]).toEqual(["3h30", "3 h 30"])
    expect([colon(), semicolon()]).toEqual(["\u00a0: ", "\u00a0; "])
    expect(english(() => [colon(), semicolon()])).toEqual([": ", "; "])
    expect([insideSentence("Samedi"), english(() => insideSentence("Saturday"))]).toEqual(["samedi", "Saturday"])
    expect(english(() => fmtRange("22:00", "02:00"))).toMatch(/\(next day\)$/)
  })

  it("answers in it, except the sentences kept in the database", () => {
    const say = serverTexts("commonAnswers")
    const kept = frenchTexts("commonAnswers")
    expect(say("invalidRequest")).toBe(kept("invalidRequest"))
    expect(english(() => say("invalidRequest"))).not.toBe(kept("invalidRequest"))
    expect(english(() => kept("invalidRequest"))).toBe(kept("invalidRequest"))
  })

  it("writes the home of an association and the page not found", () => {
    expect(english(() => [orgHomeWords("seeShifts"), orgHomeWords("seeShifts", "activite")])).toEqual(["See the shifts", "See the sessions"])
    expect(english(() => orgHomeTitle("benevole"))).not.toBe(orgHomeTitle("benevole"))
    expect(english(notFoundTitle)).not.toBe(notFoundTitle())
  })

  it("gives the ready-made content in it", () => {
    expect(readerTexts({ fr: 1, en: 2 })).toBe(1)
    expect(english(() => readerTexts({ fr: 1, en: 2 }))).toBe(2)
    expect(english(libraryTemplates).map((t) => t.id)).toEqual(libraryTemplates().map((t) => t.id))
  })
})

describe("the default agreement", () => {
  const own = english(() => buildVolunteerCharter({}))
  it("is a default in both languages, never taken for the association's own text", () => {
    expect(own).not.toBe(DEFAULT_VOLUNTEER_CHARTER)
    expect([isCustomizedCharter(own), isCustomizedCharter(DEFAULT_VOLUNTEER_CHARTER), isCustomizedCharter("Our own rules.")]).toEqual([false, false, true])
  })
  it("follows the reader, while the association's own text stays as written", () => {
    expect(resolveCharterText(DEFAULT_VOLUNTEER_CHARTER, true, "en")).toBe(own)
    expect(resolveCharterText(null, true, "en")).toBe(own)
    expect(resolveCharterText("Nos règles.", true, "en")).toBe("Nos règles.")
  })
})

describe("the language of an email", () => {
  const rows = { organiser: null as null | { language: string | null }, volunteer: null as null | { language: string | null } }
  const adminUser = { findFirst: vi.fn(async () => rows.organiser) }
  const volunteer = { findFirst: vi.fn(async () => rows.volunteer) }
  const db = { adminUser, volunteer } as unknown as Parameters<typeof recipientLanguage>[2]
  const to = { organizationId: "org-a", recipient: { email: "Ana@example.org" } }

  afterEach(() => { rows.organiser = rows.volunteer = null; vi.clearAllMocks() })

  it("is the one its sender asks for, without reading anything", async () => {
    expect(await recipientLanguage({ ...to, locale: "en" }, undefined, db)).toBe("en")
    expect(volunteer.findFirst).not.toHaveBeenCalled()
  })
  it("is French where the association offers nothing else, whatever was kept", async () => {
    rows.volunteer = { language: "en" }
    expect(await recipientLanguage(to, { languages: [] }, db)).toBe("fr")
    expect(await recipientLanguage({ recipient: to.recipient }, { languages: ["en"] }, db)).toBe("fr")
    expect(volunteer.findFirst).not.toHaveBeenCalled()
  })
  it("is the volunteer's, read in the association of the email only", async () => {
    rows.volunteer = { language: "en" }
    expect(await recipientLanguage({ ...to, volunteerId: "v1" }, { languages: ["en"] }, db)).toBe("en")
    expect(volunteer.findFirst).toHaveBeenCalledWith({ where: { id: "v1", organizationId: "org-a" }, select: { language: true } })
    expect(adminUser.findFirst).not.toHaveBeenCalled()
  })
  it("is the organiser's account before the volunteer of the same address", async () => {
    rows.organiser = { language: null }
    rows.volunteer = { language: "en" }
    expect(await recipientLanguage(to, { languages: ["en"] }, db)).toBe("fr")
    rows.organiser = null
    expect(await recipientLanguage(to, { languages: ["en"] }, db)).toBe("en")
  })
  it("is kept at sign-up only where there is a choice", () => {
    expect(signupLanguage("org-a")).toEqual({})
    keepOfferedLanguages([{ id: "org-a", slug: "a", languages: ["en"] }])
    expect(signupLanguage("org-a")).toEqual({ language: "fr" })
    expect(english(() => signupLanguage("org-a"))).toEqual({ language: "en" })
    expect(english(() => signupLanguage("org-b"))).toEqual({})
  })

  it("writes again the dates its caller wrote in French, after a stay in the queue as well", () => {
    const data = JSON.parse(JSON.stringify({ title: "Fête", shifts: [{ name: "Bar", ...spoken({ date: ["day", day], until: null }) }] }))
    expect(data.shifts[0]).toMatchObject({ date: "vendredi 4 juillet", until: null })
    expect(english(() => saySpokenFields(data))).toEqual({ title: "Fête", shifts: [{ name: "Bar", date: english(() => dateText(day, "en", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })), until: null }] })
    // Queued by a version that writes something this one does not know: the French words stay.
    expect(english(() => saySpokenFields({ date: "vendredi 4 juillet", $say: { date: ["constructor", day] } }))).toEqual({ date: "vendredi 4 juillet" })
  })

  it("is the one of the whole email, whoever sends it", () => {
    const offer = (locale?: string) => render({ kind: "waitlist_offered", locale, recipient: { email: "a@example.org" }, data: {
      volunteerName: "Julie Martin", eventTitle: "Fête & Cie", shiftLabel: "Bar", shiftStart: "09:00", shiftEnd: "12:30", confirmUrl: "https://a.example/x",
      ...spoken({ shiftDate: ["day", day], expiresAt: ["moment", new Date("2031-07-01T16:00:00Z"), "Europe/Zurich"] }),
    } })
    const en = offer("en")
    expect(en.html).toContain('<html lang="en">')
    expect(en.text).toContain("Friday")
    expect(en.text.replaceAll("Fête", "")).not.toMatch(/[éèàùê«»]|vendredi|juillet/)
    // An organiser reading in English sends a volunteer without a language: French, whole.
    expect(english(() => offer())).toEqual(offer())
  })
})

describe("the reminder of the day in English", () => {
  it.each([[0, "very soon"], [1, "in 1 hour "], [2, "in 2 hours "]])("with %i hours left, says « %s »", (hours, words) => {
    expect(textsOf("reminderEmails", "en")("today.text", { hours, eventTitle: "Fête" })).toContain(words)
  })
})

describe("the language of a page, chosen by the proxy", () => {
  const ask = (over: Partial<Parameters<typeof pageLanguages>[0]>) => {
    const { language, languages } = pageLanguages({ pathname: "/fete", orgSlug: "a", acceptLanguage: "en-GB,en;q=0.9", ...over })
    return { language, languages }
  }
  const french = { language: "fr", languages: ["fr"] }
  const both = { language: "en", languages: ["fr", "en"] }
  const offer = () => keepOfferedLanguages([{ id: "org-a", slug: "a", languages: ["en"] }])

  it("is French until the association offers another", () => {
    expect(ask({})).toEqual(french)
    offer()
    expect(ask({})).toEqual(both)
    expect(ask({ orgSlug: "b" })).toEqual(french)
  })
  it("is the choice kept on the browser before the browser's own", () => {
    offer()
    expect(ask({ chosen: "fr" })).toEqual({ ...both, language: "fr" })
    expect(ask({ chosen: "auto" })).toEqual(both)
    expect(ask({ chosen: "en", acceptLanguage: "fr-CH" })).toEqual(both)
  })
  it("is an organiser's own on their screens, in their association's languages", () => {
    offer()
    const admin = { pathname: "/admin/events", orgSlug: null, acceptLanguage: "fr-CH" }
    expect(ask({ ...admin, user: { role: "organizer", organizationId: "org-a", language: "en" } })).toEqual(both)
    expect(ask({ ...admin, user: { role: "organizer", organizationId: "org-b", language: "en" } })).toEqual(french)
    // The account first, then the browser's languages, then French: a choice kept on this browser never wins over the account.
    const organiser = (language: string | null, acceptLanguage: string) => ask({ ...admin, acceptLanguage, chosen: language && (language === "fr" ? "en" : "fr") || undefined, user: { role: "organizer", organizationId: "org-a", language } }).language
    expect([organiser("en", "fr-CH"), organiser("fr", "en-GB"), organiser(null, "en-GB"), organiser(null, "fr-CH"), organiser(null, "de-CH")]).toEqual(["en", "fr", "en", "fr", "fr"])
    // What the layout compares with the page's own: the same rule, from the account as it is now.
    expect(organiserLanguage({ role: "organizer", organizationId: "org-a", language: "en" }, "fr-CH")).toBe("en")
    expect(organiserLanguage({ role: "super_admin", organizationId: null, language: "en" }, "en")).toBe("fr")
    // Their account says nothing of the pages they open as a volunteer.
    expect(ask({ acceptLanguage: "fr-CH", user: { role: "organizer", organizationId: "org-a", language: "en" } })).toEqual({ ...both, language: "fr" })
  })
  it("offers no change in another site's frame, where the browser would not keep it", () => {
    offer()
    expect(ask({ framed: true })).toEqual({ language: "en", languages: ["en"] })
  })
  it("follows the browser where nobody is signed in on the site's own address, once an association offers it", () => {
    keepOfferedLanguages([])
    for (const pathname of ["/admin/login", "/admin/accept-invite", "/admin/reset-password"]) {
      keepOfferedLanguages([])
      expect(ask({ pathname, orgSlug: null }), pathname).toEqual(french)
      offer()
      expect(ask({ pathname, orgSlug: null }), pathname).toEqual(both)
      expect(ask({ pathname, orgSlug: null, acceptLanguage: "fr-CH" }), pathname).toEqual({ ...both, language: "fr" })
      expect(ask({ pathname, orgSlug: null, chosen: "fr" }), pathname).toEqual({ ...both, language: "fr" })
      // On an association's own address, the association decides.
      expect(ask({ pathname, orgSlug: "b" }), pathname).toEqual(french)
    }
  })
  it("is the one of the address on the public site, whatever the browser or an earlier choice", () => {
    const english = { language: "en", languages: ["en"] }
    for (const pathname of ["/en", "/en/features", "/og-image.png/en/features"]) expect(ask({ pathname, orgSlug: null, acceptLanguage: "fr-CH", chosen: "fr" }), pathname).toEqual(english)
    for (const pathname of ["/", "/fonctionnalites", "/entraide", "/og-image.png/doc"]) expect(ask({ pathname, orgSlug: null }), pathname).toEqual(french)
    // The site's own form says its language; no other route listens to it.
    expect(ask({ pathname: "/api/public/signup", orgSlug: null, asked: "en" })).toEqual(english)
    expect(ask({ pathname: "/tarifs", orgSlug: null, asked: "en" })).toEqual(french)
  })
  it("is French on the public site and for the operator", () => {
    offer()
    expect(ask({ pathname: "/doc/admin", orgSlug: null })).toEqual(french)
    expect(ask({ pathname: "/admin/events", orgSlug: null, user: { role: "super_admin", organizationId: "org-a" } })).toEqual(french)
  })
})

describe("the line that offers a language", () => {
  const shown = (over: Partial<Parameters<typeof pageLanguages>[0]>) => pageLanguages({ pathname: "/fete", orgSlug: "a", acceptLanguage: "de-CH,de;q=0.9", ...over }).offer
  const offer = (events: { slug: string; language: string }[] = []) => keepOfferedLanguages([{ id: "org-a", slug: "a", languages: ["en"], events }])
  it("shows while the page is not in the browser's language, until one is chosen", () => {
    expect(shown({})).toBe(false)
    offer()
    expect(shown({})).toBe(true)
    expect(shown({ chosen: "en" })).toBe(false)
    for (const acceptLanguage of ["fr-CH", "en-GB,en;q=0.9", "de,en;q=0.5", null]) expect(shown({ acceptLanguage }), String(acceptLanguage)).toBe(false)
  })
  it("shows on an event in a fixed language, for a browser that asks for the other one", () => {
    offer([{ slug: "fete", language: "en" }])
    expect([shown({ acceptLanguage: "fr-CH" }), shown({ acceptLanguage: "en-GB" }), shown({ acceptLanguage: "fr-CH", framed: true })]).toEqual([true, false, false])
  })
  it("stays away from an organiser whose account has a language", () => {
    offer()
    const admin = (language: string | null) => shown({ pathname: "/admin/events", orgSlug: null, user: { role: "organizer", organizationId: "org-a", language } })
    expect([admin("en"), admin(null)]).toEqual([false, true])
  })
})

describe("the default of an association and the language of an event", () => {
  const ask = (over: Partial<Parameters<typeof pageLanguages>[0]>) => pageLanguages({ pathname: "/fete", orgSlug: "a", acceptLanguage: "de-CH", ...over }).language
  const keep = (over: object) => keepOfferedLanguages([{ id: "org-a", slug: "a", languages: ["en"], ...over }])

  it("uses the default only when the browser asks for none of the languages", () => {
    keep({ defaultLanguage: "en" })
    expect([ask({}), ask({ acceptLanguage: null }), ask({ acceptLanguage: "fr-CH" }), ask({ chosen: "fr" })]).toEqual(["en", "en", "fr", "fr"])
    expect(ask({ pathname: "/admin/events", orgSlug: null, user: { role: "organizer", organizationId: "org-a" } })).toBe("en")
    keep({ languages: [], defaultLanguage: "en" })
    expect(ask({})).toBe("fr")
  })
  it("puts the event's language before the browser's, on its pages and its API only", () => {
    keep({ events: [{ slug: "fete", language: "en" }] })
    for (const pathname of ["/fete", "/fete/acces", "/api/public/fete"]) expect(ask({ pathname, acceptLanguage: "fr-CH" }), pathname).toBe("en")
    expect([ask({ pathname: "/", acceptLanguage: "fr-CH" }), ask({ pathname: "/marche", acceptLanguage: "fr-CH" }), ask({ orgSlug: "b", acceptLanguage: "fr-CH" })]).toEqual(["fr", "fr", "fr"])
    expect(ask({ chosen: "fr", acceptLanguage: "en-GB" })).toBe("fr")
    keep({ events: [{ slug: "fete", language: "fr" }] })
    expect(ask({ acceptLanguage: "en-GB" })).toBe("fr")
  })
  it("puts the language known behind a personal link before the browser's, after the choice made here", () => {
    keep({})
    const mine = { pathname: "/my/abc", known: "en", acceptLanguage: "fr-CH" }
    expect([ask(mine), ask({ ...mine, chosen: "fr" }), ask({ ...mine, known: null })]).toEqual(["en", "fr", "fr"])
  })
  it("answers a form in the language of its page, and no page listens to that", () => {
    keep({})
    expect(ask({ pathname: "/api/public/registrations", page: "en", acceptLanguage: "fr-CH" })).toBe("en")
    expect(ask({ pathname: "/api/public/registrations", page: "fr", chosen: "en" })).toBe("fr")
    expect(ask({ pathname: "/api/public/registrations", page: "xx", acceptLanguage: "en" })).toBe("en")
    expect(ask({ page: "en", acceptLanguage: "fr-CH" })).toBe("fr")
  })
  it("keeps the choice of the sign-in page after it, while the account says nothing", () => {
    keep({})
    const admin = { pathname: "/admin/events", orgSlug: null, chosen: "en", acceptLanguage: "fr-CH" }
    expect([ask({ ...admin, user: { role: "organizer", organizationId: "org-a", language: null } }), ask({ ...admin, user: { role: "organizer", organizationId: "org-a", language: "fr" } })]).toEqual(["en", "fr"])
    expect(organiserLanguage({ role: "organizer", organizationId: "org-a", language: null }, "fr-CH", "en")).toBe("en")
  })
  it("writes to somebody whose language is unknown in the association's default", async () => {
    const nobody = { adminUser: { findFirst: async () => null }, volunteer: { findFirst: async () => null } } as unknown as Parameters<typeof recipientLanguage>[2]
    const to = { organizationId: "org-a", recipient: { email: "ana@example.org" } }
    expect(await recipientLanguage(to, { languages: ["en"], defaultLanguage: "en" }, nobody)).toBe("en")
    expect(await recipientLanguage(to, { languages: [], defaultLanguage: "en" }, nobody)).toBe("fr")
  })
})
