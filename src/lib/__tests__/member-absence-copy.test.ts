// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { hourLabel, memberAbsenceEndQuestion, memberAbsenceLine, memberAbsenceOrigin, memberAbsencePreviewTitle, memberAbsenceSaved } from "../member-absence-copy"

const today = "2031-03-01"

describe("member absence copy (#1923, lot 5c)", () => {
  it("writes hours and lines the way the page reads them", () => {
    expect(hourLabel("17:00")).toBe("17h")
    expect(hourLabel("16:30")).toBe("16h30")
    expect(memberAbsenceLine({ day: "2031-03-11", eventTitle: "Épicerie", roleName: "Caisse", startTime: "17:00", endTime: "20:00", status: "requested" }, today))
      .toBe("mardi 11 mars, 17h–20h, Épicerie, Caisse, demande en attente")
    expect(memberAbsenceLine({ day: "2032-01-06", eventTitle: "Bar", roleName: "Bar", startTime: "19:00", endTime: "23:30" }, today))
      .toBe("mardi 6 janvier 2032, 19h–23h30, Bar, Bar")
  })

  it("says who wrote the absence and what the preview finds", () => {
    expect(memberAbsenceOrigin("admin")).toBe("Enregistrée par l'organisation")
    expect(memberAbsenceOrigin("volunteer")).toBe("Indiquée par le membre")
    expect(memberAbsencePreviewTitle(0)).toBe("Rien à annuler sur ces dates")
    expect(memberAbsencePreviewTitle(3)).toBe("Ce qui sera annulé (3)")
    expect(memberAbsenceEndQuestion(true, "Lukas Meier")).toBe("Terminer aujourd'hui l'absence de Lukas Meier ?")
  })

  it("never promises an email that was not queued", () => {
    const range = { fromDay: "2031-03-10", untilDay: "2031-03-31" }
    expect(memberAbsenceSaved(range, today, 2, 0, false, true)).toBe("Absence enregistrée du lundi 10 mars au lundi 31 mars. 2 inscriptions annulées. Un email part au membre avec ce détail.")
    expect(memberAbsenceSaved(range, today, 0, 0, true, false)).toBe("Dates de l'absence modifiées : désormais du lundi 10 mars au lundi 31 mars. Aucune inscription à annuler sur ces dates. Aucun email n'a pu partir : prévenez le membre vous-même.")
    // With dates kept, the list follows and the email line after it.
    expect(memberAbsenceSaved(range, today, 1, 2, false, true)).toBe("Absence enregistrée du lundi 10 mars au lundi 31 mars. 1 inscription annulée. 2 restent, leur délai d'annulation est passé :")
  })
})

// Design review of the absence screens (#1923): what cannot be undone, said before confirming.
import { memberAbsenceConfirmWarning } from "../member-absence-copy"
describe("memberAbsenceConfirmWarning", () => {
  it("names the count and that the places can be taken, nothing when nothing goes", () => {
    expect(memberAbsenceConfirmWarning(0)).toBeNull()
    expect(memberAbsenceConfirmWarning(1)?.replace(/\u00a0/g, " ")).toBe("Cette inscription sera annulée : sa place pourra être reprise, elle ne revient pas si vous supprimez l'absence ensuite.")
    expect(memberAbsenceConfirmWarning(4)).toMatch(/^Ces 4 inscriptions seront annulées/)
  })
})
