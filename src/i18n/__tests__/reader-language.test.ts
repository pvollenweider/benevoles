// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { LANGUAGE_NAMES } from "../locales"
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
import { keepPublishedLanguages } from "../published-languages"
import { keepOfferedLanguages } from "../offered-languages"
import { organiserLanguage, pageLanguages } from "../page-languages"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))

const english = <T>(write: () => T) => inLanguage("en", write)
const day = new Date("2031-07-04T00:00:00Z")

afterEach(() => { keepOfferedLanguages([]); keepPublishedLanguages([]) })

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
    expect(readerTexts(LANGUAGE_NAMES)).toBe("Français")
    expect(english(() => readerTexts(LANGUAGE_NAMES))).toBe("English")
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

  it("is the person's everywhere once English is published, else the association's default", async () => {
    keepPublishedLanguages(["en"])
    rows.volunteer = { language: "en" }
    expect(await recipientLanguage(to, { languages: [] }, db)).toBe("en")
    rows.volunteer = null
    expect([await recipientLanguage(to, { languages: [] }, db), await recipientLanguage(to, { languages: [], defaultLanguage: "en" }, db)]).toEqual(["fr", "en"])
    expect(english(() => signupLanguage("org-b"))).toEqual({ language: "en" })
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
  type Asked = Parameters<typeof pageLanguages>[0]
  const ask = (over: Partial<Asked>) => {
    const { language, languages } = pageLanguages({ pathname: "/fete", orgSlug: "a", acceptLanguage: "en-GB,en;q=0.9", ...over })
    return { language, languages }
  }
  const french = { language: "fr", languages: ["fr"] }
  const both = (language: "fr" | "en") => ({ language, languages: ["fr", "en"] })
  const keep = (over: object = {}) => keepOfferedLanguages([{ id: "org-a", slug: "a", languages: [], ...over }])
  const organiser = (over: object = {}) => ({ role: "organizer", organizationId: "org-a", language: null, ...over })
  const publish = () => { keep(); keepPublishedLanguages(["en"]) }

  it("is a choice for every association once English is published, known or not", () => {
    keep()
    expect(ask({ chosen: "en" })).toEqual(french)
    publish()
    expect(ask({ chosen: "en" })).toEqual(both("en"))
    expect(ask({ chosen: "en", orgSlug: "created-a-moment-ago" })).toEqual(both("en"))
    expect(ask({ pathname: "/admin/events", orgSlug: null, user: organiser({ organizationId: "org-new", language: "en" }) })).toEqual(both("en"))
  })
  it("is a choice before that for those that took it during the beta", () => {
    keep({ languages: ["en"] })
    expect(ask({ chosen: "en" })).toEqual(both("en"))
    expect(ask({ chosen: "en", orgSlug: "b" })).toEqual(french)
  })

  it("never follows the browser on a volunteers' page: the event's language, else the association's, else French", () => {
    publish()
    expect(ask({})).toEqual(both("fr"))
    keep({ defaultLanguage: "en" })
    for (const acceptLanguage of ["fr-CH", "de-CH", null]) expect(ask({ acceptLanguage }), String(acceptLanguage)).toEqual(both("en"))
    keep({ defaultLanguage: "en", events: [{ slug: "fete", language: "fr" }] })
    for (const pathname of ["/fete", "/fete/acces", "/api/public/fete"]) expect(ask({ pathname }).language, pathname).toBe("fr")
    expect([ask({ pathname: "/" }).language, ask({ pathname: "/marche" }).language]).toEqual(["en", "en"])
  })
  it("ignores a default that is no longer a choice", () => {
    keep({ defaultLanguage: "en" })
    expect(ask({})).toEqual(french)
  })

  it("is the person's choice, then the one of the address, then the one known of them, then the event's", () => {
    publish()
    keep({ events: [{ slug: "fete", language: "en" }] })
    const language = (over: Partial<Asked>) => ask(over).language
    expect(language({ chosen: "fr", asked: "en", known: "en" })).toBe("fr")
    expect(language({ asked: "fr", known: "en" })).toBe("fr")
    expect(language({ known: "fr" })).toBe("fr")
    expect(language({})).toBe("en")
    for (const unknown of ["auto", "de", ""]) expect(language({ chosen: unknown, asked: unknown }), unknown).toBe("en")
  })
  it("says the language of the address without « ?lang= », whatever is shown", () => {
    publish()
    const plain = (over: Partial<Asked>) => pageLanguages({ pathname: "/fete", orgSlug: "a", acceptLanguage: "en", ...over }).plain
    expect([plain({}), plain({ asked: "en" }), plain({ chosen: "en" }), plain({ known: "en" })]).toEqual(["fr", "fr", "fr", "fr"])
    keep({ events: [{ slug: "fete", language: "en" }] })
    expect([plain({}), plain({ asked: "fr" }), plain({ pathname: "/" })]).toEqual(["en", "en", "fr"])
  })
  it("shows the switch on the volunteers' pages, never in another site's frame", () => {
    publish()
    const switched = (over: Partial<Asked>) => pageLanguages({ pathname: "/fete", orgSlug: "a", acceptLanguage: null, ...over }).switched
    expect([switched({}), switched({ pathname: "/" }), switched({ pathname: "/my/abc", orgSlug: null })]).toEqual([true, true, true])
    expect([switched({ framed: true }), switched({ pathname: "/admin/events", orgSlug: null, user: organiser() }), switched({ pathname: "/tarifs", orgSlug: null })]).toEqual([false, false, false])
    expect(ask({ framed: true, asked: "en" })).toEqual({ language: "en", languages: ["en"] })
    keepPublishedLanguages([])
    expect(switched({})).toBe(false)
  })

  it("is an organiser's own on their screens: their account, this browser's choice, its languages, the default", () => {
    publish()
    const admin = (language: string | null, acceptLanguage: string | null, chosen?: string) => ask({ pathname: "/admin/events", orgSlug: null, acceptLanguage, chosen, user: organiser({ language }) }).language
    expect([admin("en", "fr-CH", "fr"), admin("fr", "en-GB", "en"), admin(null, "fr-CH", "en"), admin(null, "en-GB"), admin(null, "de-CH")]).toEqual(["en", "fr", "en", "en", "fr"])
    keep({ defaultLanguage: "en" })
    expect([admin(null, "de-CH"), admin(null, "fr-CH")]).toEqual(["en", "fr"])
    // What the layout compares with the page's own: the same rule, from the account as it is now.
    expect(organiserLanguage(organiser({ language: "en" }), "fr-CH")).toBe("en")
    expect(organiserLanguage(organiser(), "fr-CH", "en")).toBe("en")
    expect(organiserLanguage({ role: "super_admin", organizationId: null, language: "en" }, "en")).toBe("fr")
    // Their account says nothing of the pages they open as a volunteer.
    expect(ask({ user: organiser({ language: "en" }) }).language).toBe("en")
    keep()
    expect(ask({ user: organiser({ language: "en" }) }).language).toBe("fr")
  })
  it("follows the browser where nobody is signed in on the site's own address", () => {
    for (const pathname of ["/admin/login", "/admin/accept-invite", "/admin/reset-password"]) {
      keepPublishedLanguages([])
      keep()
      expect(ask({ pathname, orgSlug: null }), pathname).toEqual(french)
      publish()
      expect(ask({ pathname, orgSlug: null }), pathname).toEqual(both("en"))
      expect(ask({ pathname, orgSlug: null, acceptLanguage: "fr-CH" }), pathname).toEqual(both("fr"))
      expect(ask({ pathname, orgSlug: null, chosen: "fr" }), pathname).toEqual(both("fr"))
    }
  })
  it("answers a form in the language of its page, and no page listens to that", () => {
    publish()
    expect(ask({ pathname: "/api/public/registrations", page: "en" }).language).toBe("en")
    expect(ask({ pathname: "/api/public/registrations", page: "fr", chosen: "en" }).language).toBe("fr")
    expect(ask({ pathname: "/api/public/registrations", page: "xx", chosen: "en" }).language).toBe("en")
    expect(ask({ page: "en" }).language).toBe("fr")
  })
  it("is the one of the address on the public site, whatever the browser or an earlier choice", () => {
    publish()
    const english = { language: "en", languages: ["en"] }
    for (const pathname of ["/en", "/en/features", "/og-image.png/en/features"]) expect(ask({ pathname, orgSlug: null, acceptLanguage: "fr-CH", chosen: "fr" }), pathname).toEqual(english)
    for (const pathname of ["/", "/fonctionnalites", "/doc/admin", "/og-image.png/doc"]) expect(ask({ pathname, orgSlug: null, chosen: "en" }), pathname).toEqual(french)
    // The site's own form says its language; no other page of the site listens to it.
    expect(ask({ pathname: "/api/public/signup", orgSlug: null, asked: "en" })).toEqual(english)
    expect(ask({ pathname: "/tarifs", orgSlug: null, asked: "en" })).toEqual(french)
  })
  it("is French for the operator", () => {
    publish()
    expect(ask({ pathname: "/admin/events", orgSlug: null, user: { role: "super_admin", organizationId: "org-a" } })).toEqual(french)
  })
})
