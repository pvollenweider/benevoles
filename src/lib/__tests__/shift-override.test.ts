import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import {
  guardShiftPlacement, shiftOverrideKey, shiftOverrideOf,
  shiftOverrideWarning, shiftOverrideWords, takenText, type ShiftOverrideNeed,
} from "../shift-override"
import { overrideLogValue } from "../log-values"
import { cancelledShiftMessage, shiftOverrideBody } from "../shift-override-answer"
import { frenchTimes } from "../spoken-time-answer"

const over = textsOf("shiftOverride")

const NBSP = " "
const words = { roleName: "Bar", label: "Bar", date: "2030-07-04", startTime: "10:00", endTime: "12:00" }
const need = (over: Partial<ShiftOverrideNeed & typeof words> = {}) => ({ shiftId: "s1", key: "k", closed: false, full: true, markedFull: false, occupied: 5, capacity: 5, ...words, ...over })

describe("guardShiftPlacement (AUTHZ-15)", () => {
  it("lets a shift with a free place and open sign-ups through", () => {
    expect(guardShiftPlacement("manual_add", "v1", { id: "s1", status: "open", capacity: 5, occupied: 4 })).toEqual({ kind: "ok" })
  })

  it("refuses a cancelled shift, whatever its places", () => {
    expect(guardShiftPlacement("manual_add", "v1", { id: "s1", status: "cancelled", capacity: 5, occupied: 0 })).toEqual({ kind: "cancelled" })
  })

  it("asks once every place is taken, even while the shift is still stored as open", () => {
    expect(guardShiftPlacement("manual_add", "v1", { id: "s1", status: "open", capacity: 5, occupied: 5 })).toEqual({
      kind: "confirm",
      need: { shiftId: "s1", key: "o1|manual_add|v1|s1|open|5|5", closed: false, full: true, markedFull: false, occupied: 5, capacity: 5 },
    })
  })

  it("asks on a shift marked « Complet » by hand, places left or not (Codex)", () => {
    expect(guardShiftPlacement("accept", "r1", { id: "s1", status: "full", capacity: 5, occupied: 3 })).toMatchObject({ kind: "confirm", need: { full: true, markedFull: true } })
    expect(guardShiftPlacement("accept", "r1", { id: "s1", status: "full", capacity: 5, occupied: 5 })).toMatchObject({ kind: "confirm", need: { full: true, markedFull: false } })
  })

  it("asks on a closed shift, places left or not", () => {
    expect(guardShiftPlacement("restore", "r1", { id: "s1", status: "closed", capacity: 5, occupied: 1 })).toMatchObject({ kind: "confirm", need: { closed: true, full: false } })
    expect(guardShiftPlacement("restore", "r1", { id: "s1", status: "closed", capacity: 5, occupied: 5 })).toMatchObject({ kind: "confirm", need: { closed: true, full: true } })
  })
})

describe("shiftOverrideKey", () => {
  it("is bound to the action, the subject, the status, the spots taken and the places", () => {
    const base = { id: "s1", status: "open", capacity: 5, occupied: 5 }
    const key = shiftOverrideKey("manual_add", "v1", base)
    expect(shiftOverrideKey("accept", "v1", base)).not.toBe(key)
    expect(shiftOverrideKey("manual_add", "v2", base)).not.toBe(key)
    expect(shiftOverrideKey("manual_add", "v1", { ...base, occupied: 6 })).not.toBe(key)
    expect(shiftOverrideKey("manual_add", "v1", { ...base, capacity: 6 })).not.toBe(key)
    expect(shiftOverrideKey("manual_add", "v1", { ...base, status: "closed" })).not.toBe(key)
  })
})

describe("the confirmation's words", () => {
  it("one full shift: the state, the question, then what it becomes", () => {
    expect(shiftOverrideWords(over, frenchTimes, "manual_add", "Emma", [need()])).toEqual({
      title: "Créneau complet",
      lead: `Ce créneau est complet${NBSP}: 5 places sur 5 sont prises. Ajouter Emma quand même${NBSP}?`,
      lines: ["Bar, jeudi 4 juillet, de 10h à 12h.", "Il y aura 6 personnes pour 5 places."],
      confirmLabel: "Ajouter quand même",
    })
  })

  it("a closed shift says so in its own sentence", () => {
    expect(shiftOverrideWords(over, frenchTimes, "restore", "Emma Rochat", [need({ closed: true, full: false, occupied: 2 })]).lead)
      .toBe(`Les inscriptions à ce créneau sont fermées${NBSP}: 2 places sur 5 sont prises. Rétablir l'inscription de Emma Rochat quand même${NBSP}?`)
  })

  it("several shifts: a plural title and one line each", () => {
    const out = shiftOverrideWords(over, frenchTimes, "manual_add", "Emma", [need(), need({ shiftId: "s2", closed: true, full: false, occupied: 1, capacity: 1, label: "Matin" })])
    expect(out.title).toBe("2 créneaux complets ou fermés")
    expect(out.lines).toEqual([
      `Bar, jeudi 4 juillet, de 10h à 12h${NBSP}: complet, 5 places sur 5 sont prises. Il y aura 6 personnes pour 5 places.`,
      `Bar, Matin, jeudi 4 juillet, de 10h à 12h${NBSP}: inscriptions fermées, 1 place sur 1 est prise. Il y aura 2 personnes pour 1 place.`,
    ])
  })

  it("the availability assistant's button says « Inscrire »", () => {
    expect(shiftOverrideWords(over, frenchTimes, "register", "Emma", [need()])).toMatchObject({ lead: expect.stringMatching(/Inscrire Emma quand même\u00a0\?$/), confirmLabel: "Inscrire quand même" })
  })

  it("counts the places taken in good French", () => {
    expect(takenText(over, { occupied: 1, capacity: 2 })).toBe("1 place sur 2 est prise")
    expect(takenText(over, { occupied: 0, capacity: 3 })).toBe("aucune place sur 3 n'est prise")
    expect(takenText(over, { occupied: 3, capacity: 3 })).toBe("3 places sur 3 sont prises")
  })

  it("the warning of a dialog already open", () => {
    expect(shiftOverrideWarning(over, [need({ markedFull: true, occupied: 3 })])).toBe(`Ce créneau est marqué complet${NBSP}: 3 places sur 5 sont prises. Il y aura 4 personnes pour 5 places.`)
  })

  it("the log keeps the state confirmed, after the addition", () => {
    expect(overrideLogValue(need())).toBe("complet, 6 sur 5")
    expect(overrideLogValue(need({ closed: true, full: false, occupied: 2 }))).toBe("inscriptions fermées, 3 sur 5")
  })

  it("the cancelled shift's refusal says to reopen it first", () => {
    expect(cancelledShiftMessage("Bar")).toBe(`Le créneau « Bar » est annulé${NBSP}: rien n'a été fait. Rouvrez d'abord le créneau.`)
  })
})

describe("the 409 body", () => {
  it("is read back by the pages, and only for this refusal", () => {
    const body = shiftOverrideBody([need()])
    expect(body.code).toBe("shift_override")
    expect(body.error).toContain("rien n'a été ajouté")
    expect(shiftOverrideOf(body)).toEqual([need()])
    expect(shiftOverrideOf({ code: "availability", outside: [] })).toBeNull()
    expect(shiftOverrideOf({ code: "shift_override", shifts: [] })).toBeNull()
    expect(shiftOverrideOf(null)).toBeNull()
  })
})
