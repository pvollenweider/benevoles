import { textsOf } from "@/i18n/testing"
import { describe, expect, it } from "vitest"
import { bulkAttendanceMessage, type BulkAttendanceRow } from "../attendance-bulk-message"

const t = textsOf("registrationList")

const changed = (n: number): BulkAttendanceRow[] => Array.from({ length: n }, () => ({ changed: true }))
const recorded = (n: number): BulkAttendanceRow[] => Array.from({ length: n }, () => ({ changed: false }))

describe("bulkAttendanceMessage (#1598)", () => {
  it("counts every row when all of them changed", () => {
    expect(bulkAttendanceMessage(t, "check_in", 3, changed(3))).toBe("3 personnes marquées présentes.")
    expect(bulkAttendanceMessage(t, "check_in", 1, changed(1))).toBe("1 personne marquée présente.")
    expect(bulkAttendanceMessage(t, "undo_absent", 2, changed(2))).toBe("Absence annulée pour 2 personnes.")
    expect(bulkAttendanceMessage(t, "mark_left_early", 1, changed(1))).toBe("1 personne marquée partie avant la fin.")
  })

  it("says how many rows were left unchanged because they were already recorded", () => {
    expect(bulkAttendanceMessage(t, "check_in", 5, [...changed(3), ...recorded(2)]))
      .toBe("3 personnes marquées présentes. 2 autres personnes non modifiées : déjà marquées sur un autre appareil.")
    expect(bulkAttendanceMessage(t, "mark_absent", 2, [...changed(1), ...recorded(1)]))
      .toBe("1 personne marquée absente. 1 autre personne non modifiée : déjà marquée sur un autre appareil.")
  })

  it("asks to reload when an unchanged row moved or is gone", () => {
    expect(bulkAttendanceMessage(t, "check_in", 4, [...changed(2), { changed: false, moved: true }, ...recorded(1)]))
      .toBe("2 personnes marquées présentes. 2 autres personnes non modifiées : inscriptions modifiées entre-temps. Rechargez la page pour voir leur état actuel.")
    expect(bulkAttendanceMessage(t, "undo_check_in", 2, [...changed(1), { changed: false, gone: true }]))
      .toBe("Présence annulée pour 1 personne. 1 autre personne non modifiée : inscription modifiée entre-temps. Rechargez la page pour voir son état actuel.")
  })

  it("names another device when nothing changed and every row was already recorded", () => {
    expect(bulkAttendanceMessage(t, "check_in", 2, recorded(2)))
      .toBe("Rien n'a changé : ces personnes ont déjà été marquées sur un autre appareil.")
    expect(bulkAttendanceMessage(t, "check_in", 1, recorded(1)))
      .toBe("Rien n'a changé : cette personne a déjà été marquée sur un autre appareil.")
  })

  it("does not name another device when nothing changed because rows moved or are gone", () => {
    const text = bulkAttendanceMessage(t, "mark_absent", 2, [{ changed: false, moved: true }, { changed: false, gone: true }])
    expect(text).toBe("Rien n'a changé : ces inscriptions ont été modifiées entre-temps. Rechargez la page pour voir leur état actuel.")
    expect(text).not.toContain("autre appareil")
    expect(bulkAttendanceMessage(t, "check_in", 1, [{ changed: false, gone: true }]))
      .toBe("Rien n'a changé : cette inscription a été modifiée entre-temps. Rechargez la page pour voir son état actuel.")
  })

  it("counts rows missing from the answer as unchanged", () => {
    expect(bulkAttendanceMessage(t, "check_in", 3, changed(2)))
      .toBe("2 personnes marquées présentes. 1 autre personne non modifiée : déjà marquée sur un autre appareil.")
  })
})
