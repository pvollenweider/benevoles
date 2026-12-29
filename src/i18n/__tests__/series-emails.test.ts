/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render } from "@/lib/notifications/templates"
import { emailTextsOutside } from "../testing"

/** Every state of the emails of a series of dates (#1921, #1923, #1933, #648), as [name, kind, data]. */
const tuesday = { weekdays: [2], everyWeeks: 1, monthWeeks: [] }
const slot = { roleName: "Bar", startTime: "17:00", endTime: "20:00" }
const base = { volunteerName: "Julie<b> Martin", eventTitle: "Fête & Cie", organizationName: "Les Amis & Co", orgSlug: "amis", editToken: "example", ...slot }
const cases: [string, string, object][] = []
const add = (kind: string, ...variants: object[]) => variants.forEach((v, i) => cases.push([`${kind} ${i}`, kind, { ...base, ...v }]))

const REASONS = ["full", "overlap", "role_limit", "workload", "minimum_age", "reserved", "assigned_only", "unknown"]
const date = (outcome: string, reason: string | null = null) => ({ day: "2031-03-11", outcome, reason })
add("series_recap",
  { pattern: tuesday, dates: [date("registered")], reminder: "none", calendarHint: true },
  { pattern: tuesday, dates: ["registered", "waiting", "requested"].map((o) => date(o)), reminder: "eve" },
  { pattern: tuesday, dates: REASONS.map((r) => date("refused", r)), reminder: "eve", eveUnavailable: true },
  { pattern: tuesday, dates: [date("registered")], reminder: "monthly", calendarHint: true, editToken: null })
const item = { registrationId: "r1", editToken: "example", pattern: tuesday, until: "2032-06-29", ...slot }
add("series_confirm", { items: [item] }, { items: [item, { ...item, registrationId: "r2" }] })
const lines = ["place", "waiting", "request", "expected"].map((state, i) => ({ day: "2031-03-11", state, ...(i === 1 ? { hours: "18:00–21:00" } : {}) }))
add("series_digest", { month: "2031-03", sections: [{ title: "Titre en français", series: { pattern: tuesday, roleName: "Bar" }, hours: "17:00–20:00", lines }] }, { month: "2031-03", sections: [{ title: "Chaque mardi · Bar", hours: "17:00–20:00", lines: lines.slice(0, 1) }], editToken: null })
const names = { holderName: "Max <D.>", recipientName: "Zoé R." }
const days = (n: number) => Array.from({ length: n }, () => "2031-03-11")
add("series_handover_offer", ...[1, 2, 9, 10].map((n) => ({ ...names, days: days(n), expiresDay: "2031-03-11", url: "https://a.example/p?a=1&b=2" })))
const both = (over: object) => [{ ...names, audience: "recipient", ...over }, { ...names, audience: "holder", ...over }, { ...names, recipientName: "", organizationName: "", audience: "holder", ...over }]
add("series_handover_done", ...both({ days: days(2), kept: [] }), ...both({ days: days(1), kept: days(1) }))
add("series_handover_pending", ...both({ days: days(1) }))
add("series_handover_ended", ...["withdrawn", "refused", "expired", "approval_expired", "declined", "impossible"].flatMap((outcome) => both({ days: days(1), outcome, reason: outcome === "impossible" ? "Ce créneau est complet." : null })))
add("series_handover_approval_needed", { ...names, eventId: "e1", days: days(2) })

const emailOf = (kind: string, data: object, locale?: string) => render({ kind, locale, recipient: { email: "a@example.org", name: "Julie" }, data } as never)
const french = (name: string) => {
  const [, kind, data] = cases.find(([n]) => n === name)!
  return emailOf(kind, data)
}

afterEach(() => vi.unstubAllEnvs())

describe("the emails of a series of dates in the pseudo-language", () => {
  beforeEach(() => vi.stubEnv("I18N_PSEUDO", "true"))
  /** What people wrote, dates still in French, the title of a digest queued before #648 reached it, the site's name, the addresses written in full. */
  const KNOWN = ["Les Amis & Co", "Fête & Cie", "Ce créneau est complet.", "Max <D.>", "Zoé R.", "Chaque mardi · Bar", "mardi 11 mars 2031", "mardi 11 mars", "29 juin 2032", "mars", "Bar", "benevol.app", "http://localhost:3000/my/example?serie=r1", "http://localhost:3000/my/example?serie=r2"]
  it.each(cases)("%s: has no text outside the catalogue", (_, kind, data) => {
    const email = emailOf(kind, data, "fr-x-pseudo")
    expect(email.html).toContain('<html lang="fr-x-pseudo">')
    expect(emailTextsOutside({ ...email, text: email.text.replace(/https?:\/\/[^\s"<\]]+/g, "") }, KNOWN)).toEqual([])
  })
})

describe("the emails of a series of dates in French", () => {
  it("agree with the number of dates", () => {
    expect(french("series_recap 0").subject).toBe("Chaque mardi · Bar : 1 nouvelle date — Fête & Cie")
    expect(french("series_recap 1").text).toContain("3 nouvelles dates de ta série « Chaque mardi · Bar » (17:00–20:00) pour Fête & Cie :")
    expect(french("series_handover_offer 0").text).toContain("La date qui passerait à toi :")
    expect(french("series_handover_offer 2").text).toContain("- et 1 autre\n")
    expect(french("series_handover_offer 3").text).toContain("- et 2 autres\n")
  })
  it("say why a date has no place, and an unknown reason in general words", () => {
    const { text } = french("series_recap 2")
    expect(text).toContain("mardi 11 mars : pas de place : complet")
    expect(text).toContain("pas de place : inscription impossible")
  })
  it("name the person, or say who when the name is unknown", () => {
    expect(french("series_handover_ended 1").text).toContain("Tu as retiré ta proposition. Tu restes inscrit·e à toutes les dates du créneau Bar (17:00–20:00) de Fête & Cie.")
    expect(french("series_handover_ended 5").text).toContain("La personne que tu as proposée a refusé de reprendre ton créneau.")
    expect(french("series_handover_ended 14").text).toContain("La passation n'a pas été validée par l'équipe.")
  })
  it("give no page to the person before the approval", () => {
    expect(french("series_handover_pending 0").text).not.toContain("http")
    expect(french("series_handover_pending 1").text).toContain("Mes inscriptions :\nhttp")
  })
  it("escape what people wrote", () => {
    expect(french("series_handover_done 0").html).toContain("à la place de Max &lt;D.&gt;.")
    expect(french("series_recap 0").html).toContain("Bonjour Julie&lt;b&gt;,")
  })
})
