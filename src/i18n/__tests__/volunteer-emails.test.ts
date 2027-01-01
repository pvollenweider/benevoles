/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render } from "@/lib/notifications/templates"
import { ORG_EMAIL_SCOPE_SENTENCE } from "@/lib/org-personal-page"
import { REPLACEMENT_CALL_SUBJECT } from "@/lib/replacement-send-server"
import { emailTextsOutside, textsOf } from "../testing"

/** Every state of the other emails to volunteers (#648), as [name, kind, data]. */
const s = (over: object = {}) => ({ roleName: "Bar", label: "Soir", date: "2026-07-14", startTime: "10:00", endTime: "12:30", ...over })
const night = { startTime: "22:00", endTime: "02:00" }
const base = { volunteerName: "Julie<b> Martin", firstName: "Julie<b>", organizationName: "Les Amis & Co", eventTitle: "Fête & Cie", orgSlug: "amis", eventSlug: "fete", editToken: "example" }
const org = { orgToken: "example" }
const cases: [string, string, object][] = []
const add = (kind: string, ...variants: object[]) => variants.forEach((v, i) => cases.push([`${kind} ${i}`, kind, { ...base, ...v }]))
const asked = { datesLabel: "du 10 au 12 juillet", deadlineLabel: null, token: "example" }
add("availability_request", asked, { ...asked, deadlineLabel: "dimanche 28 juin à 23h59", reminder: true }, { ...asked, organizationName: "" })
const call = { shift: { id: "s1", ...s() }, requiresApproval: false, placesFree: 1, callUrl: "https://a.example/r?a=1&b=2", callToken: "example" }
add("replacement_call", call, { ...call, placesFree: 3, place: " Entrée <B> ", note: " Salut <toi> " }, { ...call, requiresApproval: true, shift: { id: "s1", ...s(night) } }, { ...call, requiresApproval: true, placesFree: 2 })
const away = (day: string, over: object = {}) => ({ day, eventTitle: "Fête & Cie", roleName: "Bar", startTime: "10:00", endTime: "12:00", ...over })
const absence = { fromDay: "2031-03-10", untilDay: "2031-04-15", changed: false, cancelled: [], kept: [] }
add("absence_recorded", absence, { ...absence, ...org, changed: true, cancelled: [away("2031-03-18"), away("2031-03-11")], kept: [away("2031-03-10")] }, { ...absence, untilDay: "2031-03-10", cancelled: [away("2031-03-10")], kept: [away("2031-03-10"), away("2031-03-10", { startTime: "08:00" })] })
add("org_personal_link", org)
add("org_personal_link_renewed", org)
const detailed = s({ ...night, locationDetails: " Entrée <B> ", instructions: "Viens <tôt>" })
add("shift_swap_applied", { gave: s(), received: detailed })
add("shift_swap_ended", ...["expired", "refused", "cancelled", "withdrawn", "declined", "impossible"].map((outcome) => ({ outcome, kept: s() })), { outcome: "impossible", reason: "Ce créneau est complet.", kept: detailed }, { outcome: "refused", organizationName: undefined, kept: s({ label: null }) })
add("shift_swap_offered", { otherName: "Max <D.>", gives: s(), receives: detailed, deadline: "lundi à 10h" }, { otherName: " ", gives: s(), receives: s(), deadline: "lundi à 10h" })
const targeted = { subject: "Infos <pratiques>", message: "Le parking P2 est fermé.", shifts: [] }
add("targeted_message", { ...targeted, shifts: [{ label: "Bar", date: "sam. 20 juin", ...night }] }, { ...targeted, ...org }, { ...targeted, editToken: undefined, signupUrl: "https://a.example/i?a=1&b=2" })

const emailOf = (kind: string, data: object, locale?: string) => render({ kind, locale, recipient: { email: "a@example.org", name: "Julie" }, data } as never)
const only = (name: string) => {
  const [, kind, data] = cases.find(([n]) => n === name)!
  return emailOf(kind, data)
}

afterEach(() => vi.unstubAllEnvs())

describe("the other emails to volunteers in the pseudo-language", () => {
  beforeEach(() => vi.stubEnv("I18N_PSEUDO", "true"))
  /** What people wrote, dates prepared before the email is rendered, the site's name. */
  const KNOWN = [
    "Les Amis & Co", "Fête & Cie", "Salut <toi>", "Entrée <B>", "Viens <tôt>", "ce créneau est complet", "Max <D.>", "Bar", "du 10 au 12 juillet",
    "dimanche 28 juin à 23h59", "Infos <pratiques>", "Le parking P2 est fermé.", "sam. 20 juin", "lundi à 10h", "lundi 10 mars 2031", "mardi 11 mars 2031", "mardi 18 mars 2031", "mardi 15 avril 2031", "benevol.app",
  ]
  it.each(cases)("%s: has no text outside the catalogue", (_, kind, data) => {
    const email = emailOf(kind, data, "fr-x-pseudo")
    expect(email.html).toContain('<html lang="fr-x-pseudo">')
    expect(emailTextsOutside({ ...email, text: email.text.replace(/https?:\/\/[^\s"<\]]+/g, "") }, KNOWN)).toEqual([])
  })
})

describe("the other emails to volunteers in French", () => {
  it("say the same thing as the pages and the history not converted yet", () => {
    expect(only("org_personal_link 0").text).toContain(textsOf("orgPage")("link.scope", { organization: "Les Amis & Co" }))
    expect(only("absence_recorded 1").text).toContain(ORG_EMAIL_SCOPE_SENTENCE("Les Amis & Co"))
    expect(only("replacement_call 0").subject.toLowerCase()).toBe(`fête & cie : ${REPLACEMENT_CALL_SUBJECT().toLowerCase()}`)
  })
  it("agree with the number of places and dates", () => {
    expect(only("replacement_call 0").text).toContain("Une place est libre :")
    expect(only("replacement_call 1").text).toContain("Des places sont libres :")
    expect(only("replacement_call 3").text).toContain("acceptées ou refusées par Les Amis & Co. S'il n'y en a plus")
    expect(only("absence_recorded 0").text).toContain("Tu n'avais aucune inscription à annuler sur ces dates.")
    expect(only("absence_recorded 1").text).toContain("Ces 2 inscriptions ont été annulées :")
    expect(only("absence_recorded 2").text).toContain("Ton absence le lundi 10 mars 2031 a été enregistrée par Les Amis & Co.")
  })
  it("give the reason of an impossible swap inside the sentence, escaped place and all", () => {
    const { text, html } = only("shift_swap_ended 6")
    expect(text).toContain("L'échange ne peut plus être effectué : ce créneau est complet. Rien n'a changé")
    expect(text).toContain("- Lieu : Entrée <B>\n- À savoir : Viens <tôt>")
    expect(html).toContain("<br>Lieu : Entrée &lt;B&gt;<br>À savoir : Viens &lt;tôt&gt;")
  })
})
