/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render } from "@/lib/notifications/templates"
import type { OpenShift } from "@/lib/open-shifts"
import { openShiftLine, OPEN_SHIFTS_SUBJECT } from "@/lib/open-shifts-answer"
import { emailTextsOutside } from "../testing"

/** Every state of the reminders, the member invitation and the open places (#648), as [name, kind, data]. */
const s = (over: object = {}) => ({ roleName: "Bar", label: "Soir", date: "vendredi 10 juillet", startTime: "10:00", endTime: "12:30", ...over })
const night = { startTime: "22:00", endTime: "02:00" }
const info = { locationDetails: "Entrée B", contactName: "Léa", contactPhone: "079 000 00 00", instructions: "Viens <tôt>", latitude: 46.2, longitude: 6.1, readBefore: [{ title: "Caisse", url: "https://a.example/p" }] }
const info2 = { dayContactName: "Zoé", dayContactPhone: "078", sectorLeaderNames: ["Ana"], readBefore: [{ title: "Caisse", url: "https://a.example/p" }] }
const base = { volunteerName: "Julie<b> Martin", organizationName: "Les Amis & Co", eventTitle: "Fête & Cie", orgSlug: "amis", eventSlug: "fete", editToken: "example" }
const org = { orgToken: "example" }
const cancel = "Tu peux annuler jusqu'au lundi."
const cases: [string, string, object][] = []
const add = (kind: string, ...variants: object[]) => variants.forEach((v, i) => cases.push([`${kind} ${i}`, kind, { ...base, ...v }]))
for (const kind of ["reminder_j2", "reminder_j1", "reminder_dd", "reminder_rule"]) add(kind,
  { shifts: [s()] },
  { shifts: [s({ ...info, label: "Bar" })], cancelNotice: cancel, cancelClosed: true, hoursUntil: 1 },
  { ...org, shifts: [s({ ...info2, ...night })], cancelNotice: cancel, hoursUntil: 3 },
  { ...org, shifts: [s()], cancelClosed: true, hoursUntil: 0 },
  { shifts: [s(info), s({ ...night, ...info })], hoursUntil: 5 },
  { shifts: [s(), s(info2), s(night)], cancelClosed: true, cancelNotice: cancel },
  { ...org, shifts: [s(), s(night)], hoursUntil: 2 },
)
const c = { label: "Bar · Soir", roleName: "Bar", date: "10/07/2026", startTime: "10:00", endTime: "12:30" }
add("manual_reminder", { customMessage: "Salut <toi>\nà demain", shifts: [c] }, { ...org, customMessage: "", shifts: [c, c] }, { ...org, customMessage: "Salut <toi>".repeat(12), shifts: [] })
const invite = { memberName: "Julie<b> Martin", eventDate: "le 10 juillet", eventLocation: null, message: null, token: "example" }
add("member_invite", invite, { ...invite, registrantWord: "membre", eventLocation: "Parc <A>", message: "Salut <toi>" }, { ...invite, registrantWord: "benevole" })
const open = (id: string, over: object = {}) => ({ id, roleName: "Bar", label: "Bar", date: "2026-07-10", startTime: "10:00", endTime: "12:00", placesLeft: 1, ...over })
const signupUrl = "https://a.example/fete?a=1&x=1"
add("open_shifts",
  { signupUrl, shifts: [open("s1")] },
  { signupUrl, note: " Salut <toi> ", declineUrl: "https://a.example/n?a=1&b=2", shiftDeclineUrls: { s1: "https://a.example/d?a=1&b=2" }, shifts: [open("s1", { label: "Soir", placesLeft: 3 }), open("s2", { ...night, placesLeft: 2 })] },
)

const emailOf = (kind: string, data: object, locale?: string) => render({ kind, locale, recipient: { email: "a@example.org", name: "Julie" }, data } as never)
const only = (name: string) => {
  const [, kind, data] = cases.find(([n]) => n === name)!
  return emailOf(kind, data)
}

afterEach(() => vi.unstubAllEnvs())

describe("the reminders and invitations in the pseudo-language", () => {
  beforeEach(() => vi.stubEnv("I18N_PSEUDO", "true"))
  /** What people wrote, sentences and dates prepared before the email is rendered, the site's name. */
  const KNOWN = [
    cancel, "Salut <toi>", "à demain", "Les Amis & Co", "Fête & Cie", "Parc <A>", "Bar · Soir", "Bar", "Entrée B", "Léa", "Ana", "Zoé", "Viens <tôt>", "Caisse",
    "vendredi 10 juillet", "le 10 juillet", "benevol.app",
  ]
  it.each(cases)("%s: has no text outside the catalogue", (_, kind, data) => {
    const email = emailOf(kind, data, "fr-x-pseudo")
    expect(email.html).toContain('<html lang="fr-x-pseudo">')
    // Links, and a preheader cut after 100 characters in the middle of what the organiser wrote.
    const text = email.text.replace(/https?:\/\/[^\s"<\]]+/g, "")
    const html = email.html.replace(/(Salut &lt;toi&gt;)+S\w*…/g, "")
    expect(emailTextsOutside({ ...email, text, html }, KNOWN)).toEqual([])
  })
})

describe("the reminders and invitations in French", () => {
  it("say how soon the shift starts", () => {
    expect(only("reminder_dd 0").subject).toBe("C'est aujourd'hui — RDV très bientôt ! Fête & Cie")
    expect(only("reminder_dd 1").subject).toBe("C'est aujourd'hui — RDV dans 1h ! Fête & Cie")
    expect(only("reminder_dd 3").text).toContain("RDV très bientôt")
  })
  it("name a shift that ends the next day", () => {
    expect(only("reminder_j2 2").text).toContain("🕐 22:00–02:00 (jusqu'au lendemain)")
    expect(only("open_shifts 1").text).toContain("de 22:00 à 02:00 le lendemain, 2 places libres")
  })
  it("escape the preheader once", () => {
    const data = { ...base, shifts: [s({ roleName: "Bar & co", label: "Bar & co" })] }
    for (const kind of ["reminder_j2", "reminder_rule"]) {
      expect(emailOf(kind, data).html).toContain("Bar &amp; co · vendredi 10 juillet")
      expect(emailOf(kind, data).html).not.toContain("&amp;amp;")
    }
  })
  it("follow the word the association uses", () => {
    expect(only("member_invite 1").text).toContain("On a besoin de toi pour Fête & Cie !")
    expect(only("member_invite 1").html).toContain("à rejoindre l'équipe : inscris-toi")
    expect(only("member_invite 2").html).toContain("à rejoindre l'équipe bénévole : inscris-toi")
  })
  it("put the link of a sentence in the HTML only", () => {
    const { html, text } = only("open_shifts 1")
    expect(html).toContain('Pas disponible cette fois ? <a href="https://a.example/n?a=1&amp;b=2" style="color:#2563eb">Indiquer que je ne suis pas disponible</a>.')
    expect(text).toContain("Tu peux le dire ici : https://a.example/n?a=1&b=2")
  })
  it("describe an open shift as the organisers' history does", () => {
    const [, , data] = cases.find(([n]) => n === "open_shifts 1")!
    const { text, subject } = only("open_shifts 1")
    for (const shift of (data as { shifts: OpenShift[] }).shifts) expect(text).toContain(`- ${openShiftLine(shift)}\n`)
    expect(subject.toLowerCase()).toContain(OPEN_SHIFTS_SUBJECT().toLowerCase())
  })
})
