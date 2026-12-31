// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { addRange, allUnavailable, chooseDay, copyPreviousDay, editorDirty, editorFrom, editorSubmission, endsNextDay, previousDay, removeRange, setRangeTime } from "../availability-editor"
import { textsOf } from "@/i18n/testing"

const dates = ["2099-07-10", "2099-07-11", "2099-07-12"]

describe("availability editor (#1146)", () => {
  it("starts from what is stored: unanswered, available with its ranges, or not available", () => {
    const s = editorFrom(dates, [{ date: "2099-07-10", ranges: [{ startTime: "20:00", endTime: "03:00" }] }, { date: "2099-07-11", ranges: [] }])
    expect(s.days.map((d) => d.choice)).toEqual(["available", "unavailable", null])
    expect(s.days[0].ranges).toEqual([{ key: 0, start: "20:00", end: "03:00" }])
  })

  it("adds an empty range when « Disponible » is chosen, keeps ranges through « Pas disponible »", () => {
    let s = editorFrom(dates, [])
    s = chooseDay(s, "2099-07-12", "available")
    expect(s.days[2].ranges).toHaveLength(1)
    s = setRangeTime(s, "2099-07-12", s.days[2].ranges[0].key, "start", "08:00")
    s = chooseDay(s, "2099-07-12", "unavailable")
    s = chooseDay(s, "2099-07-12", "available")
    expect(s.days[2].ranges[0].start).toBe("08:00")
  })

  it("gives each new range its own key, at most six per date, and removes by key", () => {
    let s = chooseDay(editorFrom(dates, []), "2099-07-10", "available")
    for (let i = 0; i < 8; i++) s = addRange(s, "2099-07-10")
    expect(s.days[0].ranges).toHaveLength(6)
    expect(new Set(s.days[0].ranges.map((r) => r.key)).size).toBe(6)
    s = removeRange(s, "2099-07-10", s.days[0].ranges[2].key)
    expect(s.days[0].ranges).toHaveLength(5)
  })

  it("sends only the dates with a choice; « tout l'événement » answers every date", () => {
    let s = editorFrom(dates, [])
    s = chooseDay(s, "2099-07-10", "available")
    s = setRangeTime(s, "2099-07-10", 0, "start", "08:00")
    s = setRangeTime(s, "2099-07-10", 0, "end", "12:00")
    expect(editorSubmission(s)).toEqual({ ok: true, days: [{ date: "2099-07-10", ranges: [{ start: "08:00", end: "12:00" }] }] })
    const all = editorSubmission(allUnavailable(s))
    expect(all.ok && all.days.map((d) => d.ranges.length)).toEqual([0, 0, 0])
  })

  it("points at every empty time field at once, or at the first date when none is answered", () => {
    let s = chooseDay(editorFrom(dates, []), "2099-07-11", "available")
    s = setRangeTime(s, "2099-07-11", s.days[1].ranges[0].key, "end", "12:00")
    s = addRange(chooseDay(s, "2099-07-12", "available"), "2099-07-12")
    const missing = (date: string, range: number, field: "start" | "end", several: boolean) => ({ code: "missing_time", several, at: { date, range, field } })
    expect(editorSubmission(s)).toEqual({ ok: false, issues: [
      missing("2099-07-11", 0, "start", false),
      missing("2099-07-12", 0, "start", true), missing("2099-07-12", 0, "end", true),
      missing("2099-07-12", 1, "start", true), missing("2099-07-12", 1, "end", true),
    ] })
    expect(editorSubmission(editorFrom(dates, []))).toEqual({ ok: false, issues: [{ code: "no_choice", at: { date: "2099-07-10" } }] })
  })

  it("tells unsaved changes from the last save", () => {
    const saved = editorFrom(dates, [{ date: "2099-07-10", ranges: [] }])
    expect(editorDirty(saved, saved)).toBe(false)
    expect(editorDirty(chooseDay(saved, "2099-07-11", "unavailable"), saved)).toBe(true)
    // Ranges kept under « Pas disponible » are not a change: they are not sent.
    const typed = setRangeTime(chooseDay(saved, "2099-07-10", "available"), "2099-07-10", 0, "start", "08:00")
    expect(editorDirty(chooseDay(typed, "2099-07-10", "unavailable"), saved)).toBe(false)
  })

  it("copies the previous date's hours, never from nothing", () => {
    let s = chooseDay(editorFrom(dates, []), "2099-07-10", "available")
    s = setRangeTime(setRangeTime(s, "2099-07-10", 0, "start", "20:00"), "2099-07-10", 0, "end", "03:00")
    s = setRangeTime(setRangeTime(addRange(s, "2099-07-10"), "2099-07-10", 1, "start", "09:00"), "2099-07-10", 1, "end", "12:00")
    expect(previousDay(s, "2099-07-10")).toBeNull()
    const copied = copyPreviousDay(s, "2099-07-11")
    expect(copied.days[1]).toMatchObject({ choice: "available", ranges: [{ start: "20:00", end: "03:00" }, { start: "09:00", end: "12:00" }] })
    expect(new Set(copied.days.flatMap((d) => d.ranges.map((r) => r.key))).size).toBe(4)
    expect(copyPreviousDay(copied, "2099-07-12").days[2].choice).toBe("available")
    expect(copyPreviousDay(editorFrom(dates, []), "2099-07-11")).toEqual(editorFrom(dates, []))
  })

  it("tells a night range, and counts dates", () => {
    expect(endsNextDay({ start: "20:00", end: "03:00" })).toBe(true)
    expect(endsNextDay({ start: "08:00", end: "" })).toBe(false)
    expect(textsOf("eventAvailability")("datesCount", { count: 1, total: 11 })).toBe("1 date sur 11")
  })
})
