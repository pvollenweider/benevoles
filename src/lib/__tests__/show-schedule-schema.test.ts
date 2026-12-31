// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { showScheduleSchema } from "../show-schedule-schema"

const show = { name: "Concert", date: "2026-07-04", startTime: "20:00", endTime: "22:30" }

describe("showScheduleSchema", () => {
  it("accepts a schedule with valid « HH:MM » times", () => {
    const schedule = [show, { ...show, name: "Bal", startTime: "00:00", endTime: "23:59" }]
    expect(showScheduleSchema.parse(schedule)).toEqual(schedule)
  })

  it("accepts an empty schedule", () => {
    expect(showScheduleSchema.parse([])).toEqual([])
  })

  it.each(["20h", "25:99", "", "8:00", "20:60"])("refuses the start time %j with the shift time message (#1564)", (startTime) => {
    const result = showScheduleSchema.safeParse([{ ...show, startTime }])
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues[0]?.message).toBe("Heure invalide : format HH:MM, de 00:00 à 23:59. Pour un créneau qui passe minuit, saisissez une heure de fin plus petite que le début (par exemple 22:00 à 02:00).")
  })

  it.each(["20h", "25:99", ""])("refuses the end time %j", (endTime) => {
    expect(showScheduleSchema.safeParse([{ ...show, endTime }]).success).toBe(false)
  })
})
