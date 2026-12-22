// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import {
  absenceDay, absenceEndButton, absenceEndDetail, absencePreview, absencePreviewTitle,
  absenceRangeLabel, absenceSavedMessage, absenceStarted,
} from "../volunteer-absence-copy"

const today = "2031-03-01"

describe("absence labels", () => {
  it("names the days in French, with the year only when it is not this one", () => {
    expect(absenceDay("2031-03-04", today)).toBe("mardi 4 mars")
    expect(absenceDay("2032-01-06", today)).toBe("mardi 6 janvier 2032")
  })

  it("says a range, a single day and an absence under way", () => {
    expect(absenceRangeLabel({ fromDay: "2031-03-04", untilDay: "2031-04-15" }, today)).toBe("Du mardi 4 mars au mardi 15 avril")
    expect(absenceRangeLabel({ fromDay: "2031-03-04", untilDay: "2031-03-04" }, today)).toBe("Le mardi 4 mars")
    expect(absenceRangeLabel({ fromDay: "2031-02-20", untilDay: "2031-03-20" }, today)).toBe("En cours, jusqu'au jeudi 20 mars")
  })

  it("ends a started absence and deletes one to come, saying what does not come back", () => {
    expect(absenceStarted({ fromDay: "2031-02-28", untilDay: "2031-03-02" }, today)).toBe(true)
    expect(absenceStarted({ fromDay: today, untilDay: "2031-03-02" }, today)).toBe(false)
    expect(absenceEndButton(true)).toBe("Terminer l'absence")
    expect(absenceEndButton(false)).toBe("Supprimer l'absence")
    expect(absenceEndDetail(false)).toMatch(/Les dates déjà annulées ne reviennent pas/)
  })
})

describe("absencePreview", () => {
  const reg = (id: string, date: string, allowed = true) => ({ id, shift: { date: `${date}T00:00:00.000Z` }, selfCancel: { allowed } })
  it("splits the dates in range between those that go and those past their deadline", () => {
    const regs = [reg("a", "2031-03-03"), reg("b", "2031-03-04"), reg("c", "2031-03-10", false), reg("d", "2031-03-11"), reg("e", "2031-03-12")]
    const plan = absencePreview(regs, { fromDay: "2031-03-04", untilDay: "2031-03-11" })
    expect(plan.cancel.map((r) => r.id)).toEqual(["b", "d"])
    expect(plan.keep.map((r) => r.id)).toEqual(["c"])
    expect(absencePreviewTitle(2)).toBe("Ce qui sera annulé (2)")
    expect(absencePreviewTitle(0)).toBe("Rien à annuler sur ces dates")
  })
})

describe("absenceSavedMessage", () => {
  const range = { fromDay: "2031-03-10", untilDay: "2031-04-15" }
  it("says the organisation is told only when something was cancelled", () => {
    expect(absenceSavedMessage(range, today, 3, 0, false)).toBe("Absence notée du lundi 10 mars au mardi 15 avril. 3 dates annulées, l'organisation est prévenue.")
    expect(absenceSavedMessage(range, today, 0, 0, false)).toBe("Absence notée du lundi 10 mars au mardi 15 avril. Aucune inscription à annuler sur ces dates.")
    expect(absenceSavedMessage(range, today, 1, 2, true)).toBe("Absence modifiée du lundi 10 mars au mardi 15 avril. 1 date annulée, l'organisation est prévenue. 2 dates restent : délai d'annulation passé, préviens l'organisation.")
    expect(absenceSavedMessage({ fromDay: "2031-03-10", untilDay: "2031-03-10" }, today, 1, 0, false)).toMatch(/^Absence notée le lundi 10 mars\./)
  })
})

// Design review of the absence screens (#1923): the previewed range is the subject; what goes is
// said before confirming.
import { absenceConfirmWarning, absencePreviewRange } from "../volunteer-absence-copy"
describe("absencePreviewRange and absenceConfirmWarning", () => {
  it("names a new absence or new dates", () => {
    const range = { fromDay: "2031-03-10", untilDay: "2031-03-31" }
    expect(absencePreviewRange(range, "2031-01-01", false).replace(/\u00a0/g, " ")).toBe("Nouvelle absence : du lundi 10 mars au lundi 31 mars")
    expect(absencePreviewRange(range, "2031-01-01", true)).toMatch(/^Nouvelles dates\u00a0: du lundi 10 mars/)
  })
  it("says what goes and who is told, nothing when nothing goes", () => {
    expect(absenceConfirmWarning(0)).toBeNull()
    expect(absenceConfirmWarning(1)).toMatch(/^Cette date sera annulée et l'organisation prévenue\. Sa place .+ elle ne revient pas/)
    expect(absenceConfirmWarning(3)).toMatch(/^Ces 3 dates seront annulées/)
  })
})
