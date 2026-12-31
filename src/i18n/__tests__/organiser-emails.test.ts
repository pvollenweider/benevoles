/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render } from "@/lib/notifications/templates"
import { WELCOME_DOC_LINKS } from "@/lib/signup-welcome"
import { emailTextsOutside } from "../testing"

/** The emails to organisers, sector leaders and the operator (#1981), in their main states, as [name, kind, data]. */
const cases: [string, string, object][] = []
const base = { adminName: "Ana <A>", organizationName: "Les Amis & Co", eventId: "e1", eventTitle: "Fête & Cie", leaderName: "Paula Roy", orgSlug: "amis", token: "example", membersUrl: "https://a.example/m" }
const add = (kind: string, ...variants: object[]) => variants.forEach((v, i) => cases.push([`${kind} ${i}`, kind, { ...base, ...v }]))
const link = "https://a.example/x?a=1&b=2"
const value = (...items: object[]) => ({ items: items.map((v) => ({ value: v })) })

add("password_reset", { resetUrl: link })
add("admin_welcome", { adminUrl: link })
add("product_update", { subject: "Des <nouvelles>", content: "Tout va bien.", unsubscribeUrl: link })
add("release_available", { version: "3.1.0", currentVersion: "3.0.0", releaseUrl: link, upgradeDocsUrl: link })
add("operator_alert", { title: "Sauvegarde en retard", message: "Rien depuis hier.", url: link })
add("signup_confirmation", { confirmUrl: link, hours: 24 })
add("signup_account_link", { inviteUrl: link, days: 7 })
add("space_approved", { adminUrl: link })
add("admin_invite", { inviteUrl: link })
add("front_desk_invite", { eventDates: "le 14 juin 2026", untilLabel: "14 juin 2026", inviterName: "Max <D.>", inviteUrl: link })
add("past_event_notice", { firstBatchOn: "lundi 1er février 2027", events: [{ title: "Marché", ended: "3 mai 2023" }], registrations: 12, membersOnlyOld: 2 })
add("org_reactivation", { reactivateUrl: link, hours: 24 })
const inactive = { deactivationOn: "1er mars 2027", lastActivity: "2 mai 2024", keepUrl: link, previousSentOn: null, previousDeactivationOn: null }
add("org_inactivity_notice", { ...inactive, step: "first", lastActivity: null }, { ...inactive, step: "second" }, { ...inactive, step: "last", previousSentOn: "3 juin 2026", previousDeactivationOn: "4 juillet 2026" })
add("org_inactivity_deactivated", { deactivatedOn: "1er mars 2027" })
add("admin_notification", { volunteerName: "Julie <M.>", volunteerEmail: "julie@example.org", shifts: [{ label: "Soir", roleName: "Bar", date: "samedi 12 juillet", startTime: "18:00", endTime: "20:00" }] })
const gone = { volunteerName: "Julie <M.>", shiftId: "s1", shiftLabel: "Soir", roleName: "Bar", shiftDate: "samedi 12 juillet", startTime: "18:00", endTime: "20:00", placesMissing: 2, waitlistTookSpot: false, message: "Désolée <3" }
const states = [gone, { ...gone, late: true, message: null }, { ...gone, late: true, startsAt: "samedi 12 juillet à 18h" }, { ...gone, waitlistTookSpot: true }, { ...gone, placesMissing: 0 }, value(gone, { ...gone, waitlistTookSpot: true }, { ...gone, placesMissing: 0 })]
add("registration_cancelled", ...states)
add("sector_leader_withdrawal", ...states, { ...gone, late: true, sectorName: "Zone A" })
add("sector_leader_new_signup", gone, { ...gone, sectorName: "Zone A" })
add("sector_leader_invite", { roleName: "Bar" }, { roleName: "Zone A", scopeKind: "sector" })
const answers = (n: number) => value(...["Julie <M.>", "Max <D.>"].slice(0, n).map((volunteerName) => ({ volunteerName, changes: [{ label: "Taille ?", from: null, to: "Grand" }] })))
add("answers_changed", answers(1), answers(2))
add("sector_leader_answers_changed", { roleName: "Bar", ...answers(1) }, { roleName: "Bar", ...answers(2) })
add("availability_changed", value({ volunteerName: "Julie <M.>", outside: ["Bar"] }, { volunteerName: "Max <D.>", outside: [] }), value({ volunteerName: "Julie <M.>", outside: [] }))
const part = { roleName: "Bar", label: "Soir", date: "2026-07-04", startTime: "10:00", endTime: "12:00" }
add("shift_swap_approval_needed", { requester: { name: "Julie <M.>", shift: part }, counterpart: { name: "Max <D.>", shift: part }, deadline: "jeudi à 10h" })
const low = { shiftId: "s1", day: "samedi 12 juillet", roleName: "Bar", label: "Soir", startTime: "09:00", endTime: "12:00", active: 1, requested: 1, minimum: 3 }
add("minimum_alert", { items: [low] }, { items: Array.from({ length: 32 }, () => ({ ...low, active: 0, requested: 0 })) })
add("addresses_to_verify_summary", { count: 1, members: [{ name: "Julie <M.>" }] })
const member = { name: "Julie <M.>", shiftName: "Bar", when: "demain à 10h", eventTitle: "Fête & Cie", phone: null, refusals: null }
add("address_to_verify_alert", { members: [member] }, { members: [member, { ...member, name: "Max <D.>", phone: "079 000 00 00", refusals: "Deux refus." }] })
add("milestone_owner_reminder", ...[0, 1, 5].map((daysLeft) => ({ ownerName: "Ana <A>", milestoneTitle: "Commander", dueDateLabel: "samedi 17 octobre", daysLeft })))

const emailOf = (kind: string, data: object, locale?: string) => render({ kind, locale, recipient: { email: "a@example.org", name: "Ana" }, data } as never)

afterEach(() => vi.unstubAllEnvs())

describe("the emails to organisers in the pseudo-language", () => {
  beforeEach(() => vi.stubEnv("I18N_PSEUDO", "true"))
  /** What people wrote, dates prepared before the email is rendered, the pages' own titles, the site's name. */
  const KNOWN = [
    "Ana <A>", "Les Amis & Co", "Fête & Cie", "Paula", "Julie <M.>", "Max <D.>", "Désolée <3", "Zone A", "Bar", "Soir", "Taille ?", "Grand", "Commander", "Marché", "Deux refus.", "079 000 00 00", "julie@example.org",
    "Des <nouvelles>", "Tout va bien.", "Sauvegarde en retard", "Rien depuis hier.", "3.1.0", "3.0.0", "benevol.app", ...WELCOME_DOC_LINKS.map((l) => l.label),
  ]
  it.each(cases)("%s: has no text outside the catalogue", (_, kind, data) => {
    const email = emailOf(kind, data, "fr-x-pseudo")
    expect(email.html).toContain('<html lang="fr-x-pseudo">')
    expect(emailTextsOutside({ ...email, text: email.text.replace(/https?:\/\/[^\s"<\]]+/g, "") }, KNOWN)).toEqual([])
  })
})

describe("the emails to organisers in French", () => {
  const only = (name: string) => {
    const [, kind, data] = cases.find(([n]) => n === name)!
    return emailOf(kind, data)
  }
  it("name the one person hard to reach, and count several", () => {
    expect(only("address_to_verify_alert 0").subject).toBe("À joindre avant son créneau : Julie <M.>")
    expect(only("address_to_verify_alert 1").subject).toBe("2 bénévoles à joindre avant leur créneau")
  })
  it("say when a milestone is due", () => {
    expect([0, 1, 2].map((i) => only(`milestone_owner_reminder ${i}`).subject)).toEqual(["aujourd'hui", "demain", "dans 5 jours"].map((when) => `Jalon à faire ${when} : Commander`))
  })
  it("name a poste between quotes in the text and in bold in the HTML", () => {
    const email = only("sector_leader_new_signup 1")
    expect(email.text).toContain("vient de s'inscrire sur « Soir » (samedi 12 juillet · 18:00–20:00), un poste du secteur « Zone A », dont vous êtes responsable pour Fête & Cie.")
    expect(email.html).toContain("un poste du secteur <strong>Zone A</strong>, dont vous êtes responsable pour <strong>Fête &amp; Cie</strong>.")
  })
  it("count the past events to anonymise", () => {
    const [, kind, data] = cases.find(([n]) => n === "past_event_notice 0")!
    expect(emailOf(kind, data).text).toContain("Il concerne 1 événement et 12 inscriptions :")
    expect(emailOf(kind, { ...data, events: [] }).text).toContain("Il concerne 0 événement et 12 inscriptions :")
  })
})
