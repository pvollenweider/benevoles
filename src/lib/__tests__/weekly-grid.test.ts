import { describe, it, expect } from "vitest"
import { buildSingleGrid, buildWeeks, cellText, rowTimeShown, rowTitle, weekName, weekStartOf, weeklyCsv, type WeekGridShift } from "../weekly-grid"

const shift = (over: Partial<WeekGridShift>): WeekGridShift => ({
  roleName: "Accueil", label: "Accueil", date: "2026-11-30", startTime: "09:00", endTime: "12:00", capacity: 3, registrations: [], ...over,
})
const anna = { firstName: "Anna", lastName: "Müller" }
const hoa = { firstName: "Hoa", lastName: "Nguyen" }
const bilal = { firstName: "  Bilal ", lastName: "el Amrani" }

describe("weekStartOf", () => {
  it("gives the Monday of the calendar week, across months and years", () => {
    expect(weekStartOf("2026-11-30")).toBe("2026-11-30") // a Monday
    expect(weekStartOf("2026-12-06")).toBe("2026-11-30") // the Sunday after
    expect(weekStartOf("2026-12-03")).toBe("2026-11-30")
    expect(weekStartOf("2027-01-01")).toBe("2026-12-28") // a Friday, week begun in December
  })
})

describe("weekName", () => {
  it("writes the first name and the initial of the last name, trimmed and capitalised", () => {
    expect(weekName(anna)).toBe("Anna M.")
    expect(weekName(bilal)).toBe("Bilal E.")
    expect(weekName({ firstName: "Lou", lastName: "" })).toBe("Lou")
  })
})

describe("buildWeeks", () => {
  it("puts one poste with regular slots on the week's days that have a shift, one row per time range", () => {
    const weeks = buildWeeks([
      shift({ date: "2026-11-30", registrations: [hoa, anna] }),
      shift({ date: "2026-12-01", startTime: "12:00", endTime: "15:00" }),
      shift({ date: "2026-12-04", registrations: [anna] }),
    ])
    expect(weeks).toHaveLength(1)
    const [w] = weeks
    expect(w.start).toBe("2026-11-30")
    expect(w.end).toBe("2026-12-06")
    // Wednesday, Thursday, Saturday and Sunday have nothing planned: no column (owner's choice).
    expect(w.days).toEqual(["2026-11-30", "2026-12-01", "2026-12-04"])
    expect(w.groups.map((g) => g.roleName)).toEqual(["Accueil"])
    const rows = w.groups[0].rows
    expect(rows.map((r) => rowTitle(r))).toEqual(["09:00–12:00", "12:00–15:00"])
    expect(rows[0].cells.map((c) => c?.names ?? null)).toEqual([["Anna M.", "Hoa N."], null, ["Anna M."]])
    expect(rows[0].cells[0]).toMatchObject({ registered: 2, capacity: 3 })
    expect(rows[1].cells[1]).toMatchObject({ names: [], registered: 0, capacity: 3 })
  })

  it("groups several postes in the sheets' order: display order first, then first appearance", () => {
    const [w] = buildWeeks([
      shift({ roleName: "Cuisine", label: "Cuisine", displayOrder: 2 }),
      shift({ roleName: "Accueil", label: "Accueil", displayOrder: 1, date: "2026-12-01" }),
      shift({ roleName: "Bar", label: "Bar", displayOrder: 2, date: "2026-12-02" }),
    ])
    expect(w.groups.map((g) => g.roleName)).toEqual(["Accueil", "Cuisine", "Bar"])
  })

  it("keeps irregular hours apart: one row per distinct range, empty on the days without it", () => {
    const [w] = buildWeeks([
      shift({ date: "2026-11-30", startTime: "09:00", endTime: "12:00" }),
      shift({ date: "2026-12-01", startTime: "10:00", endTime: "13:00" }),
      shift({ date: "2026-12-02", startTime: "09:00", endTime: "11:00" }),
    ])
    const rows = w.groups[0].rows
    expect(rows.map(rowTitle)).toEqual(["09:00–11:00", "09:00–12:00", "10:00–13:00"])
    expect(rows[1].cells.map((c) => c !== null)).toEqual([true, false, false])
  })

  it("splits two shifts at the same time by their own label, and merges two identical ones", () => {
    const [w] = buildWeeks([
      shift({ label: "Entrée" }),
      shift({ label: "Sortie" }),
      shift({ label: "Entrée", capacity: 2, registrations: [anna] }),
    ])
    const rows = w.groups[0].rows
    expect(rows.map(rowTitle)).toEqual(["Entrée 09:00–12:00", "Sortie 09:00–12:00"])
    expect(rows[0].cells[0]).toMatchObject({ names: ["Anna M."], registered: 1, capacity: 5 })
  })

  it("keeps the highest unmet minimum when shifts share a cell", () => {
    const reached = [
      { firstName: "Aline", lastName: "Dupraz" },
      { firstName: "Bastien", lastName: "Meylan" },
      { firstName: "Chloé", lastName: "Dubois" },
      { firstName: "David", lastName: "Perret" },
      { firstName: "Emma", lastName: "Rossi" },
    ]
    const [week] = buildWeeks([
      shift({ minVolunteers: 2, registrations: [anna] }),
      shift({ capacity: 5, minVolunteers: 4, registrations: [hoa] }),
      shift({ capacity: 6, minVolunteers: 5, registrations: reached }),
    ])
    expect(week.groups[0].rows[0].cells[0]).toMatchObject({ registered: 7, capacity: 14, belowMinimum: 4 })
  })

  it("leaves a full shared cell unmarked even when one shift is below its minimum", () => {
    const [week] = buildWeeks([
      shift({ capacity: 2, minVolunteers: 2, registrations: [anna] }),
      shift({ capacity: 2, registrations: [hoa, bilal, { firstName: "Chloé", lastName: "Dubois" }] }),
    ])
    expect(week.groups[0].rows[0].cells[0]).toMatchObject({ registered: 4, capacity: 4, belowMinimum: null })
  })

  it("leaves full cells and shifts without an unmet minimum unmarked", () => {
    const [week] = buildWeeks([
      shift({ date: "2026-11-30", capacity: 1, minVolunteers: 1, registrations: [anna] }),
      shift({ date: "2026-12-01", minVolunteers: 1, registrations: [anna] }),
      shift({ date: "2026-12-02" }),
    ])
    expect(week.groups[0].rows[0].cells.map((cell) => cell?.belowMinimum)).toEqual([null, null, null])
  })

  it("makes one week per calendar week, a week across two months included, in order", () => {
    const weeks = buildWeeks([
      shift({ date: "2026-12-07" }),
      shift({ date: "2026-11-30" }),
      shift({ date: "2026-12-06", startTime: "15:00", endTime: "18:00" }),
    ])
    expect(weeks.map((w) => w.start)).toEqual(["2026-11-30", "2026-12-07"])
    expect(weeks[0].shifts).toHaveLength(2)
    expect(weeks[0].days).toEqual(["2026-11-30", "2026-12-06"])
    expect(weeks[0].groups[0].rows[1].cells[1]).not.toBeNull() // Sunday 6 December
  })

  it("keeps a night shift on the day it starts", () => {
    const [w] = buildWeeks([shift({ date: "2026-12-06", startTime: "22:00", endTime: "02:00" })])
    expect(w.start).toBe("2026-11-30")
    expect(w.days).toEqual(["2026-12-06"])
    expect(w.groups[0].rows[0].cells[0]).not.toBeNull()
    expect(rowTitle(w.groups[0].rows[0])).toBe("22:00–02:00")
  })

  it("returns no week without shifts", () => {
    expect(buildWeeks([])).toEqual([])
  })
})

describe("row titles", () => {
  it("drops the range when the label already says the start time, with or without its zero", () => {
    expect(rowTitle({ label: "Matin 09:00 - 12:00", startTime: "09:00", endTime: "12:00" })).toBe("Matin 09:00 - 12:00")
    expect(rowTimeShown({ label: "Matin 9:00", startTime: "09:00", endTime: "12:00" })).toBe(false)
    expect(rowTitle({ label: "Matin", startTime: "09:00", endTime: "12:00" })).toBe("Matin 09:00–12:00")
    // « 9:00 » inside « 19:00 » is not the start time.
    expect(rowTimeShown({ label: "Soirée 19:00", startTime: "09:00", endTime: "12:00" })).toBe(true)
  })
})

describe("weeklyCsv", () => {
  it("writes, per week, a title for the whole week, its days with a shift, one line per row, and an empty line between weeks", () => {
    const csv = weeklyCsv(buildWeeks([
      shift({ date: "2026-11-30", registrations: [hoa, anna] }),
      shift({ roleName: "Cuisine", label: "Cuisine", date: "2026-12-02", startTime: "12:00", endTime: "15:00", capacity: 2 }),
      shift({ date: "2026-12-08" }),
    ]), "benevolat")
    expect(csv.startsWith("﻿")).toBe(true)
    const lines = csv.slice(1).split("\r\n")
    expect(lines).toEqual([
      "Semaine du 30/11/2026 au 06/12/2026",
      "Poste;Horaire;Lundi 30/11/2026;Mercredi 02/12/2026",
      "Accueil;09:00–12:00;Anna M., Hoa N. (2/3);",
      "Cuisine;12:00–15:00;;aucun inscrit (0/2)",
      "",
      "Semaine du 07/12/2026 au 13/12/2026",
      "Poste;Horaire;Mardi 08/12/2026",
      "Accueil;09:00–12:00;aucun inscrit (0/3)",
      "",
    ])
  })

  it("neutralises a name a spreadsheet would read as a formula", () => {
    const csv = weeklyCsv(buildWeeks([shift({ registrations: [{ firstName: "=HYPERLINK(1)", lastName: "X" }] })]), "benevolat")
    expect(csv).toContain("'=HYPERLINK(1) X. (1/3)")
  })

  it("appends a shortage to the existing CSV cell only below the minimum", () => {
    const csv = weeklyCsv(buildWeeks([
      shift({ date: "2026-11-30", minVolunteers: 2, registrations: [anna] }),
      shift({ date: "2026-12-01", minVolunteers: 2, registrations: [anna, hoa] }),
      shift({ date: "2026-12-02", minVolunteers: 2, registrations: [anna, bilal, hoa] }),
      shift({ date: "2026-12-03", registrations: [anna] }),
    ]), "benevolat")
    expect(csv).toContain("Accueil;09:00–12:00;Anna M. (1/3) · sous le minimum (2);Anna M., Hoa N. (2/3);Anna M., Bilal E., Hoa N. (3/3);Anna M. (1/3)\r\n")
  })

  it("keeps shortages visible when several shifts share a cell", () => {
    const csv = weeklyCsv(buildWeeks([
      shift({ minVolunteers: 2, registrations: [anna] }),
      shift({ minVolunteers: 1, registrations: [anna, bilal, hoa] }),
      shift({ date: "2026-12-01", minVolunteers: 1, registrations: [anna] }),
      shift({ date: "2026-12-01", minVolunteers: 1, registrations: [hoa] }),
    ]), "benevolat")
    expect(csv).toContain("(4/6) · dont un créneau sous le minimum (2);Anna M., Hoa N. (2/6)")
  })

  it("says so when there is no shift at all", () => {
    expect(weeklyCsv([], "benevolat")).toBe("﻿Aucun créneau.\r\n")
  })

  it("leaves a day without a shift empty", () => {
    expect(cellText(null)).toBe("")
  })
})

describe("buildSingleGrid", () => {
  it("puts every day of an event over two calendar weeks in one grid, a column per day with a shift", () => {
    // Saturday 17 to Sunday 25 April 2027: the first calendar week holds only its weekend.
    const shifts = [
      shift({ roleName: "Marais", label: "Marais", date: "2027-04-17", registrations: [anna] }),
      shift({ roleName: "Marais", label: "Marais", date: "2027-04-25", registrations: [hoa] }),
      shift({ roleName: "Accueil", label: "Accueil", date: "2027-04-20" }),
    ]
    expect(buildWeeks(shifts)).toHaveLength(2)
    const grids = buildSingleGrid(shifts)
    expect(grids).toHaveLength(1)
    const [grid] = grids
    expect(grid.start).toBe("2027-04-17")
    expect(grid.end).toBe("2027-04-25")
    expect(grid.days).toEqual(["2027-04-17", "2027-04-20", "2027-04-25"])
    expect(grid.shifts).toHaveLength(3)
    // One row per poste and time range, each with one cell per column, null where the poste has no shift that day.
    const marais = grid.groups.find((g) => g.roleName === "Marais")!
    expect(marais.rows).toHaveLength(1)
    expect(marais.rows[0].cells.map((c) => c?.names ?? null)).toEqual([["Anna M."], null, ["Hoa N."]])
  })

  it("keeps the poste order and the rows of the weekly grid, and is empty without a shift", () => {
    const shifts = [
      shift({ roleName: "Cuisine", label: "Cuisine", date: "2027-04-17", displayOrder: 2 }),
      shift({ roleName: "Accueil", label: "Accueil", date: "2027-04-18", displayOrder: 1 }),
    ]
    expect(buildSingleGrid(shifts)[0].groups.map((g) => g.roleName)).toEqual(["Accueil", "Cuisine"])
    expect(buildSingleGrid([])).toEqual([])
  })
})
