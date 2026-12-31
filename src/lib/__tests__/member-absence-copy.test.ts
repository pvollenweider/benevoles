// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import { hourLabel, memberAbsenceLine, memberAbsenceOrigin, memberAbsenceSaved } from "../member-absence-copy"

const today = "2031-03-01"

describe("member absence copy (#1923, lot 5c)", () => {
  it("writes hours and lines the way the page reads them", () => {
    expect(hourLabel("17:00")).toBe("17h")
    expect(hourLabel("16:30")).toBe("16h30")
    expect(memberAbsenceLine(textsOf("memberAbsences"), { day: "2031-03-11", eventTitle: "Épicerie", roleName: "Caisse", startTime: "17:00", endTime: "20:00", status: "requested" }, today))
      .toBe("Mardi 11 mars, de 17h à 20h, Épicerie, Caisse, demande en attente")
    expect(memberAbsenceLine(textsOf("memberAbsences"), { day: "2032-01-06", eventTitle: "Bar", roleName: "Bar", startTime: "19:00", endTime: "23:30" }, today))
      .toBe("Mardi 6 janvier 2032, de 19h à 23h30, Bar, Bar")
  })

  it("says who wrote the absence and what the preview finds", () => {
    expect(memberAbsenceOrigin(textsOf("memberAbsences"), "admin")).toBe("Enregistrée par l'organisation")
    expect(memberAbsenceOrigin(textsOf("memberAbsences"), "volunteer")).toBe("Indiquée par le membre")
    expect(textsOf("memberAbsences")("previewTitle", { count: 0 })).toBe("Rien à annuler sur ces dates")
    expect(textsOf("memberAbsences")("previewTitle", { count: 3 })).toBe("Inscriptions qui seront annulées (3)")
    expect(textsOf("memberAbsences")("end.question.started", { name: "Lukas Meier" })).toBe("Terminer aujourd'hui l'absence de Lukas Meier ?")
  })

  it("never promises an email that was not queued", () => {
    const range = { fromDay: "2031-03-10", untilDay: "2031-03-31" }
    expect(memberAbsenceSaved(textsOf("memberAbsences"), range, today, 2, 0, false, true)).toBe("Absence enregistrée du lundi 10 mars au lundi 31 mars. 2 inscriptions annulées. Un email part au membre avec ce détail.")
    expect(memberAbsenceSaved(textsOf("memberAbsences"), range, today, 0, 0, true, false)).toBe("Dates de l'absence modifiées : désormais du lundi 10 mars au lundi 31 mars. Aucune inscription à annuler sur ces dates. Aucun email n'a pu partir : prévenez le membre vous-même.")
    // With dates kept, the list follows and the email line after it.
    expect(memberAbsenceSaved(textsOf("memberAbsences"), range, today, 1, 2, false, true)).toBe("Absence enregistrée du lundi 10 mars au lundi 31 mars. 1 inscription annulée. 2 restent, leur délai d'annulation est passé :")
  })
})

// Design review of the absence screens (#1923): what cannot be undone, said before confirming.
import { memberAbsenceConfirmWarning } from "../member-absence-copy"
describe("memberAbsenceConfirmWarning", () => {
  it("names the count and that the places can be taken, nothing when nothing goes", () => {
    expect(memberAbsenceConfirmWarning(textsOf("memberAbsences"), 0)).toBeNull()
    expect(memberAbsenceConfirmWarning(textsOf("memberAbsences"), 1)?.replace(/\u00a0/g, " ")).toBe("Cette inscription sera annulée : sa place pourra être reprise, elle ne revient pas si vous supprimez l'absence ensuite.")
    expect(memberAbsenceConfirmWarning(textsOf("memberAbsences"), 4)).toMatch(/^Ces 4 inscriptions seront annulées/)
  })
})

import { memberAbsenceEffects, memberAbsenceEmailLine, memberAbsenceLineParts } from "../member-absence-copy"
describe("member absence preview, second design pass (#1923)", () => {
  it("says whether the member hears of it", () => {
    expect(memberAbsenceEmailLine(textsOf("memberAbsences"), "Lukas Meier", true)).toBe("Lukas Meier reçoit un email qui le lui dit.")
    expect(memberAbsenceEmailLine(textsOf("memberAbsences"), "Lukas Meier", false).replace(/\u00a0/g, " ")).toBe("Ce membre n'a pas d'adresse email : prévenez-le vous-même.")
  })
  it("leads with the effects, the series only when there are some", () => {
    expect(memberAbsenceEffects(textsOf("memberAbsences"), false)).not.toMatch(/régulières/)
    expect(memberAbsenceEffects(textsOf("memberAbsences"), true)).toMatch(/^Pendant ces jours, ses inscriptions régulières/)
  })
  it("splits a line: date first, no state for a confirmed place", () => {
    expect(memberAbsenceLineParts(textsOf("memberAbsences"), { day: "2031-03-11", eventTitle: "Épicerie", roleName: "Caisse", startTime: "17:00", endTime: "20:00", status: "active" }, "2031-01-01"))
      .toEqual({ date: "Mardi 11 mars", details: ["de 17h à 20h", "Épicerie", "Caisse"], status: null })
  })
})
