/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render } from "@/lib/notifications/templates"
import { emailTextsOutside } from "../testing"

/** Every state of the emails of a volunteer's registration (#648), as [name, kind, data]. */
const s = (over: object = {}) => ({ roleName: "Bar", label: "Soir", date: "2026-07-14", startTime: "10:00", endTime: "12:30", ...over })
const c = (over: object = {}) => ({ ...s(), label: "Bar · Soir", date: "14/07/2026", ...over })
const info = { locationDetails: "Entrée B ?", contactName: "Léa", contactPhone: "079 000 00 00", instructions: "Viens <tôt>", latitude: 46.2, longitude: 6.1, sectorLeaderNames: ["Ana", "Bob"], mealOnTheGo: true, readBefore: [{ title: "Caisse", url: "https://a.example/p" }] }
const info2 = { latitude: 46.2, longitude: 6.1, dayContactName: "Zoé", dayContactPhone: "078", sectorLeaderNames: ["Ana"], readBefore: [{ title: "Caisse", url: "https://a.example/p" }, { title: "Bar", url: "https://a.example/q" }] }
const night = { startTime: "22:00", endTime: "02:00" }
const base = { volunteerName: "Julie<b> Martin", eventTitle: "Fête & Cie", orgSlug: "amis", eventSlug: "fete", editToken: "example" }
const org = { organizationName: "Les Amis & Co", orgToken: "example" }
const named = { organizationName: "Les Amis & Co" }
const cases: [string, string, object][] = []
const add = (kind: string, ...variants: object[]) => variants.forEach((v, i) => cases.push([`${kind} ${i}`, kind, { ...base, ...v }]))
const away = { fromDay: "2031-03-10", untilDay: "2031-03-20", days: ["2031-03-11", "2031-03-18"] }
const absence = { held: [away], waiting: [], organizationName: "Les Amis & Co" }
const cancel = "Tu peux annuler jusqu'au lundi."
add("registration_confirmation", { shifts: [c()] }, { ...org, shifts: [c(info), c({ ...info2, ...night })], confirmationMessage: "Salut {prénom}, **{créneau}** {date} {heure}", cancelNotice: cancel, absence }, { ...named, shifts: [c()], cancelNotice: cancel }, { shifts: [] })
add("registration_requested", { shifts: [c()] }, { ...named, shifts: [c(), c(night)], absence })
add("registration_refused", { shiftLabel: "Bar <x>" }, { ...named, shiftLabel: "Bar", note: " Désolé & merci " })
add("registration_removed", { shifts: [s()], editToken: null }, { ...named, shifts: [s(), s(night)] }, { ...org, shifts: [s({ label: null })] }, { shifts: [], editToken: null })
const item = (what: string, over = {}) => ({ what, when: "le 4 juillet à 10h", shift: s(over) })
add("registration_withdrawn", item("Inscription annulée"), { ...named, items: [{ value: item("Inscription annulée") }, { value: item("Demande retirée", night) }] }, { ...named, items: [{ value: item("Inscription annulée") }] })
add("registration_restored", ...["active", "requested"].flatMap((status) => [{ status, shift: s() }, { ...org, status, shift: s(night), newLink: true }]))
add("registration_added_by_organizer", { ...named, organizerName: null, shifts: [s()] }, { ...org, organizerName: "Max", shifts: [s({ duringAbsence: true })] }, { ...org, organizerName: "Max", shifts: [s(), s({ ...night, duringAbsence: true })] }, { ...named, organizerName: null, shifts: [s(), s()] })
const moved = { shiftLabel: "Bar", oldDate: "14/07", newDate: "15/07", oldStart: "10:00", newStart: "11:00", oldEnd: "12:00", newEnd: "13:00" }
add("shift_modified", moved, { ...org, ...moved })
add("shift_cancelled", { shiftLabel: "Bar & co", shiftDate: "14/07/2026" })
add("registration_link_resend", {}, { editToken: null }, { notRecorded: { reason: "ce créneau en chevauche un autre" } }, { editToken: null, notRecorded: { reason: "ce créneau en chevauche un autre" } })
add("signup_email_confirmation", { confirmUrl: "https://a.example/c", expiresAt: "lundi à 10:00", shifts: [c()] }, { confirmUrl: "https://a.example/c", expiresAt: "lundi à 10:00", shifts: [c({ waitlist: true }), c({ requiresApproval: true }), c(night)] })
const wait = { shiftLabel: "Bar", shiftDate: "14 juillet", shiftStart: "10:00", shiftEnd: "12:00" }
add("waitlist_confirmation", { ...wait, waitingPosition: 1 }, { ...named, ...wait, waitingPosition: 3, absence: { held: [], waiting: [away, { ...away, untilDay: "2031-03-10", days: ["2031-03-10"] }], organizationName: null } })

const emailOf = (kind: string, data: object, locale?: string) => render({ kind, locale, recipient: { email: "a@example.org", name: "Julie" }, data } as never)
const only = (kind: string, n = 0) => emailOf(kind, cases.find(([name]) => name === `${kind} ${n}`)![2])

afterEach(() => vi.unstubAllEnvs())

describe("the registration emails in the pseudo-language", () => {
  beforeEach(() => vi.stubEnv("I18N_PSEUDO", "true"))
  /** What people wrote, sentences and dates prepared before the email is rendered, links, the site's name. */
  const KNOWN = [
    "lundi 10 mars 2031", "mardi 11 mars 2031", "mardi 18 mars 2031", "jeudi 20 mars 2031", cancel, "ce créneau en chevauche un autre", "Inscription annulée", "Demande retirée", "le 4 juillet à 10h", "lundi à 10:00",
    "Salut Julie<b>, **Bar · Soir** mardi 14 juillet 10:00", "Salut Julie<b>, Bar · Soir mardi 14 juillet 10:00", "Désolé & merci", "14 juillet",
    "Les Amis & Co", "Fête & Cie", "Max", "Bar · Soir", "Bar & co", "Bar <x>", "Bar", "Entrée B", "Léa", "Ana", "Bob", "Zoé", "Viens <tôt>", "Caisse", "benevol.app",
  ]
  it.each(cases)("%s: has no text outside the catalogue", (_, kind, data) => {
    const email = emailOf(kind, data, "fr-x-pseudo")
    expect(email.html).toContain('<html lang="fr-x-pseudo">')
    const strip = (s: string) => s.replace(/https?:\/\/[^\s"<]+/g, "")
    expect(emailTextsOutside({ ...email, text: strip(email.text) }, KNOWN)).toEqual([])
  })
})

describe("the registration emails in French", () => {
  it("escape what people wrote, once", () => {
    const { html, text } = only("registration_link_resend")
    expect(html).toContain("Hello Julie&lt;b&gt; !")
    expect(html).toContain("Ton lien pour Fête &amp; Cie&nbsp;")
    expect(html).not.toContain("&amp;amp;")
    expect(text).toContain("tes inscriptions à Fête & Cie :")
  })
  it("quote a shift in the text and put it in bold in the HTML", () => {
    const { html, text } = only("registration_refused")
    expect(text).toContain('le créneau "Bar <x>" de Fête & Cie.')
    expect(html).toContain("le créneau <strong>Bar &lt;x&gt;</strong> de <strong>Fête &amp; Cie</strong>.")
  })
  it("agree with the number of shifts", () => {
    expect(only("registration_requested", 0).text).toContain("Ce créneau est sur validation")
    expect(only("registration_requested", 1).text).toContain("Ces créneaux sont sur validation")
    expect(only("registration_added_by_organizer", 0).text).toContain("Tu as été inscrit·e à Fête & Cie par Les Amis & Co :")
    expect(only("registration_added_by_organizer", 2).text).toContain("Tu as été inscrit·e à Fête & Cie, sur 2 créneaux, par Max (Les Amis & Co) :")
  })
  it("name a shift that ends the next day, and the team when the association is unknown", () => {
    expect(only("registration_removed", 1).text).toContain("- Bar, Soir, mardi 14 juillet, de 22h à 2h, jusqu'au lendemain")
    expect(only("registration_removed", 0).text).toContain("a été annulée par l'équipe :")
  })
})
