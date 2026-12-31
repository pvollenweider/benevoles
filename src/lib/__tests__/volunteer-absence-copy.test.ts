// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { absenceDay, absenceLengthSummary, absencePreview, absencePreviewRange, absenceRangeLabel, absenceStarted } from "../volunteer-absence-copy"
import { textsOf } from "@/i18n/testing"

const tAbsences = textsOf("memberAbsences")

const today = "2031-03-01"

describe("absence labels", () => {
  it("names the days in French, with the year only when it is not this one", () => {
    expect(absenceDay("2031-03-04", today)).toBe("mardi 4 mars")
    expect(absenceDay("2032-01-06", today)).toBe("mardi 6 janvier 2032")
  })

  it("says a range, a single day and an absence under way", () => {
    expect(absenceRangeLabel(tAbsences, { fromDay: "2031-03-04", untilDay: "2031-04-15" }, today)).toBe("Du mardi 4 mars au mardi 15 avril")
    expect(absenceRangeLabel(tAbsences, { fromDay: "2031-03-04", untilDay: "2031-03-04" }, today)).toBe("Le mardi 4 mars")
    expect(absenceRangeLabel(tAbsences, { fromDay: "2031-02-20", untilDay: "2031-03-20" }, today)).toBe("En cours, jusqu'au jeudi 20 mars")
  })

  it("tells an absence under way from one to come", () => {
    expect(absenceStarted({ fromDay: "2031-02-28", untilDay: "2031-03-02" }, today)).toBe(true)
    expect(absenceStarted({ fromDay: today, untilDay: "2031-03-02" }, today)).toBe(false)
  })
})

describe("absencePreview", () => {
  const reg = (id: string, date: string, allowed = true) => ({ id, shift: { date: `${date}T00:00:00.000Z` }, selfCancel: { allowed } })
  it("splits the dates in range between those that go and those past their deadline", () => {
    const regs = [reg("a", "2031-03-03"), reg("b", "2031-03-04"), reg("c", "2031-03-10", false), reg("d", "2031-03-11"), reg("e", "2031-03-12")]
    const plan = absencePreview(regs, { fromDay: "2031-03-04", untilDay: "2031-03-11" })
    expect(plan.cancel.map((r) => r.id)).toEqual(["b", "d"])
    expect(plan.keep.map((r) => r.id)).toEqual(["c"])
  })
})

describe("absencePreviewRange", () => {
  it("names a new absence or new dates", () => {
    const range = { fromDay: "2031-03-10", untilDay: "2031-03-31" }
    expect(absencePreviewRange(tAbsences, range, "2031-01-01", false).replace(/\u00a0/g, " ")).toBe("Nouvelle absence : du lundi 10 mars au lundi 31 mars")
    expect(absencePreviewRange(tAbsences, range, "2031-01-01", true)).toMatch(/^Nouvelles dates\u00a0: du lundi 10 mars/)
  })
})

describe("absenceLengthSummary", () => {
  it("sums up the length in words, the year only when it is not this one, and warns past two months", () => {
    expect(absenceLengthSummary(tAbsences, { fromDay: "2031-03-10", untilDay: "2031-03-31" }, "2031-01-01")).toEqual({ text: "22 jours, du lundi 10 mars au lundi 31 mars.", warning: null })
    expect(absenceLengthSummary(tAbsences, { fromDay: "2031-03-10", untilDay: "2031-03-10" }, "2031-01-01")?.text).toBe("1 jour, le lundi 10 mars.")
    const long = absenceLengthSummary(tAbsences, { fromDay: "2031-03-10", untilDay: "2032-03-01" }, "2031-01-01")
    expect(long?.text).toBe("358 jours, du lundi 10 mars au lundi 1er mars 2032.")
    expect(long?.warning?.replace(/\u00a0/g, " ")).toBe("Plus de deux mois : vérifiez l'année.")
    expect(absenceLengthSummary(tAbsences, { fromDay: "2031-03-10", untilDay: "2031-06-10" }, "2031-01-01")?.warning).toMatch(/vérifiez l'année\.$/)
  })
  it("says nothing while the dates are incomplete or in the wrong order", () => {
    expect(absenceLengthSummary(tAbsences, { fromDay: "2031-03-10", untilDay: "" }, "2031-01-01")).toBeNull()
    expect(absenceLengthSummary(tAbsences, { fromDay: "2031-03-10", untilDay: "2031-03-01" }, "2031-01-01")).toBeNull()
  })
})

describe("the saving status", () => {
  it("says how many registrations are being cancelled while saving", () => {
    expect(tAbsences("saving", { count: 3 }).replace(/\u00a0/g, " ")).toBe("Enregistrement de l'absence : 3 inscriptions à annuler…")
    expect(tAbsences("saving", { count: 1 }).replace(/\u00a0/g, " ")).toBe("Enregistrement de l'absence : 1 inscription à annuler…")
    expect(tAbsences("saving", { count: 0 })).toBe("Enregistrement de l'absence…")
  })
})
