import { describe, it, expect } from "vitest"
import { rhythmText } from "../rhythm-answer"
import {
  defaultHolidayCalendar, easterSunday, generateRecurrence, isAtMonthWeek, planChange, planStop, publicHolidays, recurrenceDays,
  recurrenceIssue, recurrenceProblem, RECURRENCE_MAX_SHIFTS, weekdayOf, type RecurrenceInput, type RuleShift,
} from "../shift-recurrence"
import { shiftProblemText } from "../shift-problem-text"
import type { ShiftProblem } from "../shift-problems"
import { textsOf } from "@/i18n/testing"

const tFields = textsOf("shiftFields")
/** A refusal, in its words. */
const said = (problem: ShiftProblem | null) => problem && shiftProblemText(tFields, problem)

const base: RecurrenceInput = {
  from: "2026-09-01", until: "2026-09-30", weekdays: [3], everyWeeks: 1,
  startTime: "14:00", endTime: "17:00", slotMinutes: 180, holidays: "none", closures: [],
}

describe("shift recurrence (#866)", () => {
  it("knows the weekday of a date", () => {
    expect(weekdayOf("2026-09-02")).toBe(3)
    expect(weekdayOf("2026-09-06")).toBe(7)
  })

  it("repeats a permanence every Wednesday of the period", () => {
    expect(recurrenceDays(base).days).toEqual(["2026-09-02", "2026-09-09", "2026-09-16", "2026-09-23", "2026-09-30"])
  })

  it("repeats every other week, counted from the week of the start date", () => {
    expect(recurrenceDays({ ...base, everyWeeks: 2 }).days).toEqual(["2026-09-02", "2026-09-16", "2026-09-30"])
    // A start on Sunday 6 September: its week (Monday 31 August) is the first one.
    expect(recurrenceDays({ ...base, from: "2026-09-06", weekdays: [1, 7], everyWeeks: 2 }).days)
      .toEqual(["2026-09-06", "2026-09-14", "2026-09-20", "2026-09-28"])
  })

  it("leaves out closures and public holidays, with their reason", () => {
    const r = recurrenceDays({ ...base, from: "2026-12-01", until: "2026-12-31", weekdays: [5], holidays: "CH", closures: ["2026-12-04"] })
    expect(r.days).toEqual(["2026-12-11", "2026-12-18"])
    expect(r.skipped).toEqual([{ date: "2026-12-04", holiday: null }, { date: "2026-12-25", holiday: "christmas" }])
  })

  it("computes Easter and the holidays that depend on it", () => {
    expect(easterSunday(2026)).toBe("2026-04-05")
    expect(easterSunday(2027)).toBe("2027-03-28")
    const fr = publicHolidays("FR", 2026)
    expect(fr.get("2026-04-06")).toBe("easterMonday")
    expect(fr.get("2026-05-14")).toBe("ascension")
    expect(fr.get("2026-05-25")).toBe("whitMonday")
    expect(fr.get("2026-07-14")).toBe("nationalDay")
    expect(fr.has("2026-08-01")).toBe(false)
    const ch = publicHolidays("CH", 2026)
    expect(ch.get("2026-04-03")).toBe("goodFriday")
    expect(ch.get("2026-08-01")).toBe("nationalDay")
    expect(ch.has("2026-07-14")).toBe(false)
    expect(publicHolidays("none", 2026).size).toBe(0)
  })

  it("spans the turn of the year", () => {
    const r = recurrenceDays({ ...base, from: "2026-12-28", until: "2027-01-08", weekdays: [5], holidays: "FR" })
    expect(r.days).toEqual(["2027-01-08"])
    expect(r.skipped).toEqual([{ date: "2027-01-01", holiday: "newYear" }])
  })

  it("repeats the daily series on each day, a slot past midnight keeping its day", () => {
    const { shifts } = generateRecurrence({ ...base, until: "2026-09-09", startTime: "22:00", endTime: "02:00", slotMinutes: 120 })
    expect(shifts.map((s) => [s.day, s.date, s.startTime])).toEqual([
      ["2026-09-02", "2026-09-02", "22:00"], ["2026-09-02", "2026-09-03", "00:00"],
      ["2026-09-09", "2026-09-09", "22:00"], ["2026-09-09", "2026-09-10", "00:00"],
    ])
  })

  it("explains what is wrong", () => {
    expect(said(recurrenceProblem({ ...base, weekdays: [] }))).toMatch(/au moins un jour/)
    expect(said(recurrenceProblem({ ...base, until: "2026-08-01" }))).toMatch(/avant la date de début/)
    expect(said(recurrenceProblem(base, { start: "2026-09-10", end: "2026-12-31" }))).toMatch(/période de l'événement/)
    expect(said(recurrenceProblem({ ...base, from: "2026-09-03", until: "2026-09-08" }))).toMatch(/Aucune date/)
    expect(said(recurrenceProblem({ ...base, closures: ["demain"] }))).toMatch(/fermeture/)
    expect(said(recurrenceProblem(base))).toBeNull()
  })

  it("names the field to fix, so the form can focus it", () => {
    expect(recurrenceIssue({ ...base, until: "2026-08-01" })?.field).toBe("until")
    expect(recurrenceIssue(base, { start: "2026-09-10", end: "2026-12-31" })?.field).toBe("from")
    expect(recurrenceIssue(base, { start: "2026-08-01", end: "2026-09-20" })?.field).toBe("until")
    expect(recurrenceIssue({ ...base, weekdays: [] })?.field).toBe("weekdays")
    expect(recurrenceIssue({ ...base, closures: ["demain"] })?.field).toBe("closures")
    expect(recurrenceIssue({ ...base, startTime: "17:00", endTime: "17:00" })?.field).toBe("startTime")
    expect(recurrenceIssue({ ...base, from: "2026-09-03", until: "2026-09-08" })).toMatchObject({ field: null, problem: { code: "noDate" } })
    expect(recurrenceIssue(base)).toBeNull()
  })

  it("refuses more than the bound", () => {
    const big = { ...base, from: "2026-01-01", until: "2026-12-31", weekdays: [1, 2, 3, 4, 5, 6, 7] as RecurrenceInput["weekdays"], startTime: "08:00", endTime: "20:00", slotMinutes: 60 }
    expect(said(recurrenceProblem(big))).toMatch(String(RECURRENCE_MAX_SHIFTS))
  })

  it("describes the rhythm and suggests a calendar from the time zone", () => {
    expect(rhythmText({ weekdays: [3], everyWeeks: 1, monthWeeks: [] })).toBe("chaque mercredi")
    expect(rhythmText({ weekdays: [2, 4], everyWeeks: 1, monthWeeks: [] })).toBe("chaque mardi et jeudi")
    expect(rhythmText({ weekdays: [6], everyWeeks: 2, monthWeeks: [] })).toBe("un samedi sur deux")
    expect(defaultHolidayCalendar("Europe/Paris")).toBe("FR")
    expect(defaultHolidayCalendar("Europe/Zurich")).toBe("CH")
    expect(defaultHolidayCalendar("America/Montreal")).toBe("none")
  })
})

const shift = (id: string, date: string, committed = 0, hasHistory = committed > 0, status = "open"): RuleShift => ({ id, date, startTime: "14:00", status, committed, hasHistory })

describe("stopping and changing a permanence from a date (#866)", () => {
  const shifts = [
    shift("a", "2026-09-02", 2),
    shift("b", "2026-09-09"),
    shift("c", "2026-09-16", 0, true),
    shift("d", "2026-09-23", 1),
    shift("e", "2026-09-30", 0, false, "cancelled"),
  ]

  it("removes empty dates, cancels quietly those with only a history, lists those with people", () => {
    const plan = planStop(shifts, "2026-09-09")
    expect(plan.remove).toEqual(["b"])
    expect(plan.cancelQuiet).toEqual(["c"])
    expect(plan.withPeople.map((s) => s.id)).toEqual(["d"])
  })

  it("changes the capacity from a date, refusing a value below the people registered", () => {
    const rule = { startTime: "14:00", endTime: "17:00", slotMinutes: 180 }
    expect(planChange(rule, shifts, "2026-09-09", { capacity: 3 })).toEqual({ update: ["b", "c", "d"], problem: null, tooSmall: [] })
    const refused = planChange(rule, shifts, "2026-09-01", { capacity: 1 })
    expect(refused.update).toEqual([])
    expect(refused.tooSmall.map((s) => s.id)).toEqual(["a"])
    expect(said(refused.problem)).toMatch(/1 date/)
  })

  it("moves the hours only for one shift per day", () => {
    expect(said(planChange({ startTime: "14:00", endTime: "17:00", slotMinutes: 180 }, shifts, "2026-09-09", { startTime: "13:30" }).problem)).toBeNull()
    expect(said(planChange({ startTime: "14:00", endTime: "18:00", slotMinutes: 120 }, shifts, "2026-09-09", { startTime: "13:30" }).problem)).toMatch(/un seul créneau par jour/)
    expect(said(planChange({ startTime: "14:00", endTime: "17:00", slotMinutes: 180 }, shifts, "2026-09-09", { startTime: "17:00" }).problem)).toMatch(/différente/)
  })

  it("says when there is nothing to do", () => {
    const rule = { startTime: "14:00", endTime: "17:00", slotMinutes: 180 }
    expect(said(planChange(rule, shifts, "2026-09-09", {}).problem)).toBe("Rien à modifier.")
    expect(said(planChange(rule, shifts, "2026-10-01", { capacity: 2 }).problem)).toMatch(/Aucune date/)
  })
})

describe("monthly pattern (#1920)", () => {
  const base = { holidays: "none" as const, closures: [] as string[], everyWeeks: 1 as const }

  it("keeps the 2nd Saturday of each month", () => {
    const { days } = recurrenceDays({ ...base, from: "2027-01-01", until: "2027-04-30", weekdays: [6], monthWeeks: [2] })
    expect(days).toEqual(["2027-01-09", "2027-02-13", "2027-03-13", "2027-04-10"])
  })

  it("keeps the last Wednesday, also in a month with five of them", () => {
    // March 2027 has five Wednesdays (3, 10, 17, 24, 31); February has four.
    const { days } = recurrenceDays({ ...base, from: "2027-02-01", until: "2027-03-31", weekdays: [3], monthWeeks: [-1] })
    expect(days).toEqual(["2027-02-24", "2027-03-31"])
  })

  it("tells the 4th from the last when a month has five occurrences", () => {
    const { days } = recurrenceDays({ ...base, from: "2027-03-01", until: "2027-03-31", weekdays: [3], monthWeeks: [4] })
    expect(days).toEqual(["2027-03-24"])
  })

  it("combines positions: 1st and 3rd Saturday", () => {
    const { days } = recurrenceDays({ ...base, from: "2027-05-01", until: "2027-05-31", weekdays: [6], monthWeeks: [1, 3] })
    expect(days).toEqual(["2027-05-01", "2027-05-15"])
  })

  it("combines weekdays: 1st Tuesday and 1st Thursday", () => {
    const { days } = recurrenceDays({ ...base, from: "2027-06-01", until: "2027-06-30", weekdays: [2, 4], monthWeeks: [1] })
    expect(days).toEqual(["2027-06-01", "2027-06-03"])
  })

  it("ignores every other week in the monthly pattern", () => {
    const monthly = recurrenceDays({ ...base, from: "2027-01-01", until: "2027-03-31", weekdays: [6], monthWeeks: [2] })
    const withTwo = recurrenceDays({ ...base, everyWeeks: 2, from: "2027-01-01", until: "2027-03-31", weekdays: [6], monthWeeks: [2] })
    expect(withTwo.days).toEqual(monthly.days)
  })

  it("leaves a public holiday out with its reason", () => {
    // The 1st Monday of April 2026 is Easter Monday (Easter Sunday is 5 April 2026).
    const { days, skipped } = recurrenceDays({ ...base, holidays: "FR", from: "2026-04-01", until: "2026-05-31", weekdays: [1], monthWeeks: [1] })
    expect(days).toEqual(["2026-05-04"])
    expect(skipped).toEqual([{ date: "2026-04-06", holiday: "easterMonday" }])
  })

  it("keeps the weekly pattern when monthWeeks is empty", () => {
    const weekly = recurrenceDays({ ...base, from: "2027-01-01", until: "2027-01-31", weekdays: [6] })
    const empty = recurrenceDays({ ...base, from: "2027-01-01", until: "2027-01-31", weekdays: [6], monthWeeks: [] })
    expect(empty.days).toEqual(weekly.days)
    expect(weekly.days).toHaveLength(5)
  })

  it("isAtMonthWeek reads the position from the day of the month", () => {
    expect(isAtMonthWeek("2027-01-07", [1])).toBe(true)
    expect(isAtMonthWeek("2027-01-08", [2])).toBe(true)
    expect(isAtMonthWeek("2027-01-25", [-1])).toBe(true)
    expect(isAtMonthWeek("2027-01-24", [-1])).toBe(false)
    expect(isAtMonthWeek("2028-02-29", [-1])).toBe(true)
  })

  it("describes the monthly rule in words", () => {
    expect(rhythmText({ weekdays: [6], everyWeeks: 1, monthWeeks: [2] })).toBe("le 2e samedi du mois")
    expect(rhythmText({ weekdays: [3], everyWeeks: 1, monthWeeks: [-1] })).toBe("le dernier mercredi du mois")
    expect(rhythmText({ weekdays: [6], everyWeeks: 1, monthWeeks: [3, 1] })).toBe("le 1er et le 3e samedi du mois")
    expect(rhythmText({ weekdays: [6], everyWeeks: 1, monthWeeks: [-1, 2, 1] })).toBe("le 1er, le 2e et le dernier samedi du mois")
    expect(rhythmText({ weekdays: [2, 4], everyWeeks: 1, monthWeeks: [1] })).toBe("le 1er mardi et jeudi du mois")
    expect(rhythmText({ weekdays: [6], everyWeeks: 2, monthWeeks: [] })).toBe("un samedi sur deux")
  })

  it("refuses an unknown position", () => {
    const issue = recurrenceIssue({ ...base, from: "2027-01-01", until: "2027-03-31", weekdays: [6], monthWeeks: [5 as never], startTime: "09:00", endTime: "12:00", slotMinutes: 180 })
    expect(issue?.field).toBe("monthWeeks")
  })
})
