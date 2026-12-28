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
    expect(absencePreviewTitle(2)).toBe("Inscriptions qui seront annulées (2)")
    expect(absencePreviewTitle(0)).toBe("Rien à annuler sur ces dates")
  })
})

describe("absenceSavedMessage", () => {
  const range = { fromDay: "2031-03-10", untilDay: "2031-04-15" }
  it("says the organisation is told only when something was cancelled", () => {
    expect(absenceSavedMessage(range, today, 3, 0, false, "Les Amis du Parc")).toBe("Absence notée du lundi 10 mars au mardi 15 avril. 3 dates annulées : un message prévient Les Amis du Parc.")
    expect(absenceSavedMessage(range, today, 0, 0, false, "Les Amis du Parc")).toBe("Absence notée du lundi 10 mars au mardi 15 avril. Aucune inscription à annuler sur ces dates.")
    expect(absenceSavedMessage(range, today, 1, 2, true, "Les Amis du Parc")).toBe("Absence modifiée du lundi 10 mars au mardi 15 avril. 1 date annulée : un message prévient Les Amis du Parc. 2 dates restent : délai d'annulation passé, préviens Les Amis du Parc.")
    expect(absenceSavedMessage({ fromDay: "2031-03-10", untilDay: "2031-03-10" }, today, 1, 0, false, "Les Amis du Parc")).toMatch(/^Absence notée le lundi 10 mars\./)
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
    expect(absenceConfirmWarning(0, "Les Amis du Parc")).toBeNull()
    expect(absenceConfirmWarning(1, "Les Amis du Parc")).toMatch(/^Cette date sera annulée, et un message préviendra Les Amis du Parc\. Sa place .+ elle ne revient pas/)
    expect(absenceConfirmWarning(3, "Les Amis du Parc")).toMatch(/^Ces 3 dates seront annulées/)
  })
})

// Second design pass (#1923): the summary under the dates, the effects first, the series only when there are some.
import { absenceEffects, absenceIntro, absenceLengthSummary, absenceEndDetail as endDetail } from "../volunteer-absence-copy"
describe("absence summary, effects and series wording", () => {
  it("sums up the length in words, the year only when it is not this one, and warns past two months", () => {
    expect(absenceLengthSummary({ fromDay: "2031-03-10", untilDay: "2031-03-31" }, "2031-01-01", "tu")).toEqual({ text: "22 jours, du lundi 10 mars au lundi 31 mars.", warning: null })
    expect(absenceLengthSummary({ fromDay: "2031-03-10", untilDay: "2031-03-10" }, "2031-01-01", "tu")?.text).toBe("1 jour, le lundi 10 mars.")
    const long = absenceLengthSummary({ fromDay: "2031-03-10", untilDay: "2032-03-01" }, "2031-01-01", "tu")
    expect(long?.text).toBe("358 jours, du lundi 10 mars au lundi 1 mars 2032.")
    expect(long?.warning?.replace(/\u00a0/g, " ")).toBe("Plus de deux mois : vérifie l'année.")
    expect(absenceLengthSummary({ fromDay: "2031-03-10", untilDay: "2031-06-10" }, "2031-01-01", "vous")?.warning).toMatch(/vérifiez l'année\.$/)
  })
  it("says nothing while the dates are incomplete or in the wrong order", () => {
    expect(absenceLengthSummary({ fromDay: "2031-03-10", untilDay: "" }, "2031-01-01", "tu")).toBeNull()
    expect(absenceLengthSummary({ fromDay: "2031-03-10", untilDay: "2031-03-01" }, "2031-01-01", "tu")).toBeNull()
  })
  it("mentions regular sign-ups only to someone who has some", () => {
    expect(absenceIntro(false)).not.toMatch(/régulières/)
    expect(absenceIntro(true)).toMatch(/inscriptions régulières/)
    expect(absenceEffects(false)).toBe("Pendant ces jours, aucune place en liste d'attente ne t'est proposée.")
    expect(absenceEffects(true)).toMatch(/inscriptions régulières n'ajoutent pas de date/)
    expect(endDetail(true, false)).toBe("Elle se termine dès aujourd'hui. Les dates déjà annulées ne reviennent pas.")
  })
})

import { absenceSavingStatus } from "../volunteer-absence-copy"
describe("absenceSavingStatus", () => {
  it("says how many registrations are being cancelled while saving", () => {
    expect(absenceSavingStatus(3).replace(/\u00a0/g, " ")).toBe("Enregistrement de l'absence : 3 inscriptions à annuler…")
    expect(absenceSavingStatus(1).replace(/\u00a0/g, " ")).toBe("Enregistrement de l'absence : 1 inscription à annuler…")
    expect(absenceSavingStatus(0)).toBe("Enregistrement de l'absence…")
  })
})
