// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { absencePreviewText, absenceRangeText, absenceSavedText, absenceSummaryText } from "../absence-texts"
import { ABSENCE_RANGE_ERRORS } from "../volunteer-absence"
import { absenceLengthSummary, absencePreviewRange, absenceRangeLabel, absenceSavingStatus } from "../volunteer-absence-copy"

const t = textsOf("absence")
const today = "2031-03-01"
const team = "Les Amis du Parc"
const range = { fromDay: "2031-03-10", untilDay: "2031-04-15" }

describe("the texts of « Tes absences » (#648)", () => {
  it("says what was really cancelled and kept, and that the association is told only when something was", () => {
    const say = (cancelled: number, kept: number, changed = false, r = range) => absenceSavedText(r, today, { cancelled, kept, changed, team }, t)
    expect(say(3, 0)).toBe("Absence notée du lundi 10 mars au mardi 15 avril. 3 dates annulées : un message prévient Les Amis du Parc.")
    expect(say(0, 0)).toBe("Absence notée du lundi 10 mars au mardi 15 avril. Aucune inscription à annuler sur ces dates.")
    expect(say(1, 2, true)).toBe("Absence modifiée du lundi 10 mars au mardi 15 avril. 1 date annulée : un message prévient Les Amis du Parc. 2 dates restent : délai d'annulation passé, préviens Les Amis du Parc.")
    expect(say(1, 0, false, { fromDay: "2031-03-10", untilDay: "2031-03-10" })).toMatch(/^Absence notée le lundi 10 mars\./)
  })

  it("says what goes before confirming, and what does not come back", () => {
    expect(t("preview.title", { count: 0 })).toBe("Rien à annuler sur ces dates")
    expect(t("preview.title", { count: 2 })).toBe("Inscriptions qui seront annulées (2)")
    expect(t("preview.warning", { count: 1, team })).toMatch(/^Cette date sera annulée, et un message préviendra Les Amis du Parc\. Sa place .+ elle ne revient pas/)
    expect(t("preview.warning", { count: 3, team })).toMatch(/^Ces 3 dates seront annulées/)
    expect(t("end.ongoing.button")).toBe("Terminer l'absence")
    expect(t("end.coming.button")).toBe("Supprimer l'absence")
    for (const end of ["ongoing", "coming"] as const) expect(t(`end.${end}.text`)).toMatch(/ Les dates déjà annulées ne reviennent pas\.$/)
  })

  it("mentions regular sign-ups only to someone who has some", () => {
    for (const [without, withSome] of [["intro", "introSeries"], ["preview.effects", "preview.effectsSeries"], ["end.ongoing.text", "end.ongoing.textSeries"], ["end.coming.text", "end.coming.textSeries"]] as const) {
      expect(t(without)).not.toMatch(/régulières/)
      expect(t(withSome)).toMatch(/inscriptions régulières/)
    }
  })

  it("says nothing of dates incomplete or in the wrong order", () => {
    expect(absenceSummaryText({ fromDay: "2031-03-10", untilDay: "" }, today, t)).toBeNull()
    expect(absenceSummaryText({ fromDay: "2031-03-10", untilDay: "2031-03-01" }, today, t)).toBeNull()
  })

  // The organiser's screen and the server still have their own French sentences: the same facts.
  it.each([
    range,
    { fromDay: "2031-03-04", untilDay: "2031-03-04" },
    { fromDay: "2031-02-20", untilDay: "2031-03-20" },
    { fromDay: "2031-12-20", untilDay: "2032-06-02" },
  ])("names dates as the organiser's screen does: %j", (r) => {
    expect(absenceRangeText(r, today, t)).toBe(absenceRangeLabel(r, today))
    for (const changing of [true, false]) expect(absencePreviewText(r, today, changing, t)).toBe(absencePreviewRange(r, today, changing))
    const [mine, theirs] = [absenceSummaryText(r, today, t), absenceLengthSummary(r, today)]
    expect(mine?.text).toBe(theirs?.text)
    expect(mine?.warning).toBe(theirs?.warning?.replace("vérifiez", "vérifie") ?? null)
  })

  it("refuses dates and counts registrations in the same words as the server and the organiser's screen", () => {
    for (const code of ["invalid", "past", "order", "too_long", "overlap"] as const) expect(t(`refused.${code}`)).toBe(ABSENCE_RANGE_ERRORS[code])
    for (const count of [0, 1, 3]) expect(t("preview.progress", { count })).toBe(absenceSavingStatus(count))
  })
})
