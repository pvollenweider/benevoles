import { deleteShiftRecapFor } from "../action-recap"
import { textsOf } from "@/i18n/testing"
import { visibleTextInName } from "@/__tests__/helpers/label-in-name"
import { describe, it, expect } from "vitest"
import { activeShiftsByDay, applyRoleOrder, eventDates, moveItem, normalizeTime, renameRole, roleOrder, shiftListStatus, sortShifts } from "../shifts-admin"
import { spokenPlaces } from "../staffing-text"
import { timelineBarDescription, timelineBarName, timelineBarTime, timelineBarPlaces } from "../timeline-bar"
import { frenchTimes } from "../spoken-time-answer"

const tState = textsOf("staffingState")
const tBar = textsOf("shiftTimeline")

const s = (id: string, over: Partial<{ roleName: string; label: string; date: string; startTime: string; status: string; displayOrder: number; registrationCount: number }> = {}) => ({
  id, roleName: "Bar", label: "Bar", date: "2030-06-01", startTime: "10:00", status: "open", displayOrder: 0, registrationCount: 0, ...over,
})

describe("eventDates", () => {
  it("every day from start to end inclusive", () => {
    expect(eventDates("2030-06-01", "2030-06-03")).toEqual(["2030-06-01", "2030-06-02", "2030-06-03"])
    expect(eventDates("2030-06-01", "2030-06-01")).toEqual(["2030-06-01"])
  })

  it("across a month boundary and a DST change", () => {
    expect(eventDates("2030-03-30", "2030-04-01")).toEqual(["2030-03-30", "2030-03-31", "2030-04-01"])
  })
})

describe("normalizeTime", () => {
  it("pads hours and minutes", () => {
    expect(normalizeTime("9")).toBe("09:00")
    expect(normalizeTime(" 9:5 ")).toBe("09:05")
    expect(normalizeTime("")).toBe("")
  })

  it("keeps out-of-range or unparsable values as typed, for the server to report", () => {
    expect(normalizeTime("24:00")).toBe("24:00")
    expect(normalizeTime("10:75")).toBe("10:75")
    expect(normalizeTime("abc")).toBe("abc")
    expect(normalizeTime("ab:30")).toBe("ab:30")
    expect(normalizeTime("10:xy")).toBe("10:xy")
  })

  // #1554: « 9h30 » used to become 09:00, a valid time saved without any message.
  it("never turns a value it does not fully understand into another time", () => {
    for (const typed of ["9h30", "9.30", "9 30", "7,5", "9:3x", "09:30:00", "9h", "-2", "9:"]) expect(normalizeTime(typed)).toBe(typed)
  })
})

describe("roles", () => {
  const shifts = [
    s("a", { roleName: "Bar", displayOrder: 100 }),
    s("b", { roleName: "Accueil", displayOrder: 0 }),
    s("c", { roleName: "Sono", displayOrder: 50, status: "cancelled" }),
  ]

  it("order by displayOrder, cancelled shifts ignored", () => {
    expect(roleOrder(shifts)).toEqual(["Accueil", "Bar"])
  })

  it("moves an item for drag and drop", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"])
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"])
  })

  it("applies a role order as displayOrder = index × 100", () => {
    expect(applyRoleOrder(shifts, ["Bar", "Accueil"]).map((x) => [x.id, x.displayOrder])).toEqual([["a", 0], ["b", 100], ["c", 50]])
  })

  it("renames a role, and labels equal to the old name follow", () => {
    const renamed = renameRole([s("a"), s("b", { label: "Bar du soir" })], "Bar", "Buvette")
    expect(renamed.map((x) => [x.roleName, x.label])).toEqual([["Buvette", "Buvette"], ["Buvette", "Bar du soir"]])
  })
})

describe("grouping and sorting", () => {
  const shifts = [
    s("late", { date: "2030-06-02", startTime: "14:00" }),
    s("early-b", { date: "2030-06-01", startTime: "09:00", displayOrder: 100 }),
    s("early-a", { date: "2030-06-01", startTime: "11:00", displayOrder: 0 }),
    s("gone", { date: "2030-06-01", status: "cancelled" }),
  ]

  it("groups active shifts by day", () => {
    const byDay = activeShiftsByDay(shifts)
    expect(Object.keys(byDay).sort()).toEqual(["2030-06-01", "2030-06-02"])
    expect(byDay["2030-06-01"].map((x) => x.id)).toEqual(["early-b", "early-a"])
  })

  it("sorts by day, then role order, then start time", () => {
    expect(sortShifts(shifts).map((x) => x.id)).toEqual(["early-a", "early-b", "late"])
  })
})

// #587: the shift's name, time and places in words, the same from the list and the timeline.
describe("spoken shift wording", () => {
  const shift = { roleName: "Bar", label: "Soir", date: "2026-07-04", startTime: "10:30", endTime: "12:15", registrationCount: 3, capacity: 5 }

  it("deleteShiftRecapFor keeps the minutes (regression: the timeline's recap said 10:00) and says « Bar, Soir »", () => {
    const recap = deleteShiftRecapFor(textsOf("planningConfirmations"), frenchTimes, shift)
    expect(recap.title).toBe("Supprimer le créneau « Bar, Soir » ?")
    expect(recap.lines[0]).toBe("Samedi 4 juillet, de 10h30 à 12h15.")
    expect(recap.lines[1]).toBe("3 bénévoles inscrits : leurs inscriptions sont annulées et ils sont prévenus par email.")
    expect(JSON.stringify(recap)).not.toMatch(/[–·]/)
  })

  it("deleteShiftRecapFor names the role alone when the label is the role", () => {
    expect(deleteShiftRecapFor(textsOf("planningConfirmations"), frenchTimes, { ...shift, label: "Bar", registrationCount: 0 }).title).toBe("Supprimer le créneau « Bar » ?")
  })

  it("spokenPlaces says the registered and the places, singular or plural", () => {
    expect(spokenPlaces(tState, 3, 5)).toBe("3 inscrits sur 5")
    expect(spokenPlaces(tState, 1, 2)).toBe("1 inscrit sur 2")
    expect(spokenPlaces(tState, 0, 2)).toBe("0 inscrit sur 2")
  })

  // axe-core 4.14 (label-content-name-mismatch): the bar's visible words, in a row, in its name.
  it("timelineBarName says the role, then the bar's visible text in its order, then the action", () => {
    expect(timelineBarName(tBar, tState, shift)).toBe("Bar, 10h30–12h15, Soir, 3/5 inscrits, 2 libres, modifier")
    expect(timelineBarName(tBar, tState, { ...shift, label: "Bar", registrationCount: 5 })).toBe("Bar, 10h30–12h15, 5/5 inscrits, Complet, modifier")
    expect(timelineBarName(tBar, tState, { ...shift, registrationCount: 4 })).toBe("Bar, 10h30–12h15, Soir, 4/5 inscrits, 1 libre, modifier")
    expect(timelineBarName(tBar, tState, { ...shift, minAge: 18 })).toBe("Bar, 10h30–12h15, Soir, 18 ans min., 3/5 inscrits, 2 libres, modifier")
  })

  it("timelineBarName holds the bar's visible text, the minimum age and the minimum included (WCAG 2.5.3)", () => {
    const cases = [shift, { ...shift, label: "Bar" }, { ...shift, minAge: 16 }, { ...shift, registrationCount: 1, minVolunteers: 2 }, { ...shift, registrationCount: 5 }, { ...shift, startTime: "22:00", endTime: "02:00" }]
    for (const s of cases) {
      const visible = [timelineBarTime(s), s.label !== s.roleName ? s.label : null, timelineBarPlaces(tBar, tState, s)].filter(Boolean).join(" ")
      expect(visibleTextInName(visible, timelineBarName(tBar, tState, s)), timelineBarName(tBar, tState, s)).toBe(true)
    }
  })

  it("timelineBarDescription says the time and places in words, and when it is full (#587)", () => {
    expect(timelineBarDescription(tBar, tState, frenchTimes, shift, false)).toBe("de 10h30 à 12h15, 3 inscrits sur 5, 2 libres")
    expect(timelineBarDescription(tBar, tState, frenchTimes, { ...shift, registrationCount: 5 }, true)).toBe("de 10h30 à 12h15, 5 inscrits sur 5, complet")
    expect(timelineBarDescription(tBar, tState, frenchTimes, { ...shift, startTime: "22:00", endTime: "02:00" }, false)).toBe("de 22h à 2h, jusqu'au lendemain, 3 inscrits sur 5, 2 libres")
    expect(timelineBarDescription(tBar, tState, frenchTimes, { ...shift, registrationCount: 4 }, false)).toBe("de 10h30 à 12h15, 4 inscrits sur 5, 1 libre")
    expect(timelineBarDescription(tBar, tState, frenchTimes, { ...shift, minAge: 18 }, false)).toBe("de 10h30 à 12h15, 3 inscrits sur 5, 2 libres, 18 ans minimum")
    for (const s of [shift, { ...shift, startTime: "22:00", endTime: "02:00" }]) expect(timelineBarDescription(tBar, tState, frenchTimes, s, false)).not.toMatch(/[–·/]/)
  })
})

// #925: the bar's « 2/4 · 2 libre » didn't say what it counted, nor agreed « libres ».
describe("timelineBarPlaces", () => {
  it("says the figures are registrations, then the free places, singular or plural", () => {
    expect(timelineBarPlaces(tBar, tState, { registrationCount: 2, capacity: 4 })).toBe("2/4 inscrits · 2 libres")
    expect(timelineBarPlaces(tBar, tState, { registrationCount: 1, capacity: 2 })).toBe("1/2 inscrit · 1 libre")
    expect(timelineBarPlaces(tBar, tState, { registrationCount: 0, capacity: 3 })).toBe("0/3 inscrit · 3 libres")
  })

  it("says « Complet » when no place is left, even over capacity", () => {
    expect(timelineBarPlaces(tBar, tState, { registrationCount: 3, capacity: 3 })).toBe("3/3 inscrits · Complet")
    expect(timelineBarPlaces(tBar, tState, { registrationCount: 4, capacity: 3 })).toBe("4/3 inscrits · Complet")
  })

  it("puts the minimum age first when the shift has one, so a narrow bar keeps it", () => {
    expect(timelineBarPlaces(tBar, tState, { registrationCount: 2, capacity: 4, minAge: 18 })).toBe("18 ans min. · 2/4 inscrits · 2 libres")
    expect(timelineBarPlaces(tBar, tState, { registrationCount: 2, capacity: 4, minAge: null })).toBe("2/4 inscrits · 2 libres")
  })
})

describe("shiftListStatus", () => {
  it("derives one status per row: never « Ouvert » for a shift whose places are taken", () => {
    expect(shiftListStatus({ status: "open", registrationCount: 4, capacity: 4 })).toBe("full")
    expect(shiftListStatus({ status: "open", registrationCount: 5, capacity: 4 })).toBe("full")
    expect(shiftListStatus({ status: "full", registrationCount: 2, capacity: 4 })).toBe("full")
    expect(shiftListStatus({ status: "open", registrationCount: 1, capacity: 4 })).toBe("open")
    expect(shiftListStatus({ status: "closed", registrationCount: 4, capacity: 4 })).toBe("closed")
  })
})

// Short shifts (#1470): a narrow bar shows its label first, and its name follows.
describe("timelineBarName with the label first", () => {
  it("puts the shift's own label before its hours, and only when it differs from the poste", () => {
    const s = { roleName: "Signaleurs", label: "Km 12", date: "2026-07-04", startTime: "08:00", endTime: "08:30", registrationCount: 0, capacity: 2 }
    expect(timelineBarName(tBar, tState, s, { labelFirst: true })).toBe("Signaleurs, Km 12, 08h–08h30, 0/2 inscrit, 2 libres, modifier")
    expect(timelineBarName(tBar, tState, s)).toBe("Signaleurs, 08h–08h30, Km 12, 0/2 inscrit, 2 libres, modifier")
    expect(timelineBarName(tBar, tState, { ...s, label: "Signaleurs" }, { labelFirst: true })).toBe("Signaleurs, 08h–08h30, 0/2 inscrit, 2 libres, modifier")
  })
})
